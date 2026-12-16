/**
 * Web bundle shim for regenerator-runtime.
 *
 * tesseract.js requires the runtime for very old engines, but its source uses
 * native async/await and the web build targets current browsers. Modern
 * browsers already have the generators and async functions this polyfill
 * would provide, so the empty module keeps the OCR chunk smaller.
 */
export {};
