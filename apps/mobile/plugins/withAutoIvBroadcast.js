const fs = require('node:fs');
const path = require('node:path');
const {
  withEntitlementsPlist,
  withXcodeProject,
} = require('@expo/config-plugins');

const TARGET_NAME = 'AutoIvBroadcast';
const APP_GROUP = 'group.com.trainercompanion.app';
const EXTENSION_DIR = path.resolve(__dirname, '../../../modules/vision-ocr/ios/AutoIvBroadcast');
const EXTENSION_FILES = ['SampleHandler.swift', 'Info.plist', 'AutoIvBroadcast.entitlements'];
const SHARED_MATH = path.resolve(__dirname, '../../../modules/vision-ocr/ios/AutoIvMath.swift');
const FRAMEWORKS = [
  'ReplayKit.framework',
  'CoreMedia.framework',
  'CoreVideo.framework',
  'CoreImage.framework',
  'Vision.framework',
  'UserNotifications.framework',
];

function unquote(value) {
  return typeof value === 'string' ? value.replace(/^"(.*)"$/, '$1') : value;
}

function copyExtensionFiles(platformRoot) {
  for (const file of EXTENSION_FILES) {
    if (!fs.existsSync(path.join(EXTENSION_DIR, file))) {
      throw new Error(`Auto IV broadcast source is missing: ${path.join(EXTENSION_DIR, file)}`);
    }
  }
  if (!fs.existsSync(SHARED_MATH)) {
    throw new Error(`Auto IV shared math is missing: ${SHARED_MATH}`);
  }
  const destination = path.join(platformRoot, TARGET_NAME);
  fs.mkdirSync(destination, { recursive: true });
  for (const file of EXTENSION_FILES) {
    fs.copyFileSync(path.join(EXTENSION_DIR, file), path.join(destination, file));
  }
  fs.copyFileSync(SHARED_MATH, path.join(destination, 'AutoIvMath.swift'));
}

function findTarget(project) {
  const section = project.pbxNativeTargetSection();
  for (const [key, target] of Object.entries(section)) {
    if (key.endsWith('_comment') || !target || typeof target !== 'object') continue;
    if (unquote(target.name) === TARGET_NAME) return { uuid: key, target };
  }
  return null;
}

function setTargetBuildSettings(project, targetUuid, settings) {
  const target = project.pbxNativeTargetSection()[targetUuid];
  const list = project.pbxXCConfigurationList()[target.buildConfigurationList];
  if (!list) throw new Error(`Auto IV target has no build configuration list`);
  for (const item of list.buildConfigurations || []) {
    const configuration = project.pbxXCBuildConfigurationSection()[item.value];
    if (!configuration) continue;
    configuration.buildSettings = configuration.buildSettings || {};
    Object.assign(configuration.buildSettings, settings);
  }
}

module.exports = function withAutoIvBroadcast(config) {
  // Keep the shared App Group on the app even if app.json is edited later.
  config = withEntitlementsPlist(config, (entitlementsConfig) => {
    const current = entitlementsConfig.modResults['com.apple.security.application-groups'];
    const groups = Array.isArray(current) ? current : [];
    if (!groups.includes(APP_GROUP)) groups.push(APP_GROUP);
    entitlementsConfig.modResults['com.apple.security.application-groups'] = groups;
    return entitlementsConfig;
  });

  return withXcodeProject(config, (xcodeConfig) => {
    const project = xcodeConfig.modResults;
    const platformRoot = xcodeConfig.modRequest.platformProjectRoot;
    copyExtensionFiles(platformRoot);

    const existing = findTarget(project);
    if (existing) return xcodeConfig;

    const appTarget = project.getFirstTarget();
    const appBundleId = xcodeConfig.ios?.bundleIdentifier || 'com.trainercompanion.app';
    const extensionBundleId = `${appBundleId}.${TARGET_NAME}`;

    const target = project.addTarget(TARGET_NAME, 'app_extension', TARGET_NAME, extensionBundleId);
    const targetUuid = target.uuid;

    // xcode@3 silently skips a target dependency when these sections do not
    // already exist. A fresh Expo project has neither.
    project.hash.project.objects.PBXTargetDependency ||= {};
    project.hash.project.objects.PBXContainerItemProxy ||= {};
    project.addTargetDependency(appTarget.uuid, [targetUuid]);

    // Make the generated embed phase explicit and strip headers from the
    // extension product, matching Xcode's normal Embed App Extensions phase.
    const appNativeTarget = project.pbxNativeTargetSection()[appTarget.uuid];
    const embedEntry = (appNativeTarget.buildPhases || []).find((phase) => phase.comment === 'Copy Files');
    if (embedEntry) {
      const embedPhase = project.hash.project.objects.PBXCopyFilesBuildPhase[embedEntry.value];
      if (embedPhase) {
        embedPhase.name = '"Embed App Extensions"';
        project.hash.project.objects.PBXCopyFilesBuildPhase[`${embedEntry.value}_comment`] = 'Embed App Extensions';
        embedEntry.comment = 'Embed App Extensions';
        for (const file of embedPhase.files || []) {
          const buildFile = project.pbxBuildFileSection()[file.value];
          if (buildFile) buildFile.settings = { ATTRIBUTES: ['RemoveHeadersOnCopy'] };
        }
      }
    }

    // addTarget creates an embed phase and target dependency, but not the
    // standard source/framework/resource phases for the new target.
    project.addBuildPhase([], 'PBXSourcesBuildPhase', 'Sources', targetUuid);
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', targetUuid);
    project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', targetUuid);

    let groupKey = project.findPBXGroupKey({ name: TARGET_NAME });
    if (!groupKey) {
      const group = project.addPbxGroup([], TARGET_NAME, TARGET_NAME);
      groupKey = group.uuid;
      project.addToPbxGroup(groupKey, project.getFirstProject().firstProject.mainGroup);
    }

    // File references are relative to the AutoIvBroadcast group. The
    // INFOPLIST_FILE and CODE_SIGN_ENTITLEMENTS settings below are relative to
    // the iOS project root, which is how Xcode expects them.
    project.addSourceFile('SampleHandler.swift', { target: targetUuid }, groupKey);
    project.addSourceFile('AutoIvMath.swift', { target: targetUuid }, groupKey);
    project.addFile('Info.plist', groupKey);
    project.addFile('AutoIvBroadcast.entitlements', groupKey);

    for (const framework of FRAMEWORKS) {
      project.addFramework(framework, { target: targetUuid });
    }

    // Keep Xcode's signing UI and EAS provisioning aligned with the app target
    // when the project already has a team/provisioning style.
    const projectAttributes = project.pbxProjectSection()[project.getFirstProject().uuid]?.attributes;
    const appAttributes = projectAttributes?.TargetAttributes?.[appTarget.uuid];
    if (appAttributes?.ProvisioningStyle) {
      project.addTargetAttribute('ProvisioningStyle', appAttributes.ProvisioningStyle, { uuid: targetUuid });
    }
    if (appAttributes?.DevelopmentTeam) {
      project.addTargetAttribute('DevelopmentTeam', appAttributes.DevelopmentTeam, { uuid: targetUuid });
    }

    setTargetBuildSettings(project, targetUuid, {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CODE_SIGN_ENTITLEMENTS: `${TARGET_NAME}/${TARGET_NAME}.entitlements`,
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: String(xcodeConfig.ios?.buildNumber || '1'),
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `${TARGET_NAME}/Info.plist`,
      IPHONEOS_DEPLOYMENT_TARGET: String(xcodeConfig.ios?.deploymentTarget || '16.4'),
      MARKETING_VERSION: String(xcodeConfig.version || '1.0.0'),
      PRODUCT_BUNDLE_IDENTIFIER: extensionBundleId,
      PRODUCT_MODULE_NAME: TARGET_NAME,
      PRODUCT_NAME: TARGET_NAME,
      SKIP_INSTALL: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '1',
    });

    return xcodeConfig;
  });
};
