/**
 * Reproduce las reglas de class-validator en ChangePwdDto:
 * IsStrongPassword usa las clases y símbolos de validator.js; MaxLength cuenta
 * pares sustitutos y selectores de presentación como una sola unidad.
 */
const VALIDATOR_SYMBOLS = new Set("-#!$@£%^&*()_+|~=`{}[]:\";'<>?,./\\ ")

function validatorMaxLength(value: string): number {
  const presentationSequences = value.match(/[^\uFE0F\uFE0E][\uFE0F\uFE0E]/g) ?? []
  const surrogatePairs = value.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g) ?? []
  return value.length - presentationSequences.length - surrogatePairs.length
}

export const PASSWORD_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: "Entre 8 y 128 caracteres", test: (v) => v.length >= 8 && validatorMaxLength(v) <= 128 },
  { label: "Una letra mayúscula (A-Z)", test: (v) => /[A-Z]/.test(v) },
  { label: "Una letra minúscula (a-z)", test: (v) => /[a-z]/.test(v) },
  { label: "Un número (0-9)", test: (v) => /[0-9]/.test(v) },
  { label: "Un símbolo admitido o un espacio", test: (v) => Array.from(v).some((character) => VALIDATOR_SYMBOLS.has(character)) },
]

export const passwordIsValid = (value: string) => PASSWORD_RULES.every((rule) => rule.test(value))
