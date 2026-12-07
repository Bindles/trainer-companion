Pod::Spec.new do |s|
  s.name           = 'VisionOcr'
  s.version        = '1.0.0'
  s.summary        = 'On-device appraisal OCR and bar sampling for Trainer Companion.'
  s.description    = 'Reads text with Vision and samples the three appraisal bars. No network, no storage.'
  s.author         = 'Trainer Companion'
  s.homepage       = 'https://trainercompanion.app'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :path => '.' }
  s.source_files   = '*.swift'
  s.resources      = ['Resources/*.json']
  s.swift_version  = '5.9'
  s.dependency 'ExpoModulesCore'
end
