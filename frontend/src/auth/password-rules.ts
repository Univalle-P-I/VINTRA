/** Reglas de `ChangePassword.newPassword` en el contrato: 8 a 128 caracteres, con mayúscula, minúscula, número y símbolo. */
export const PASSWORD_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: "Entre 8 y 128 caracteres", test: (v) => v.length >= 8 && v.length <= 128 },
  { label: "Una letra mayúscula", test: (v) => /\p{Lu}/u.test(v) },
  { label: "Una letra minúscula", test: (v) => /\p{Ll}/u.test(v) },
  { label: "Un número", test: (v) => /\d/.test(v) },
  { label: "Un símbolo, por ejemplo ! # $ % - _", test: (v) => /[^\p{L}\d\s]/u.test(v) },
]

export const passwordIsValid = (value: string) => PASSWORD_RULES.every((rule) => rule.test(value))
