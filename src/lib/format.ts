export function formatCpf(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2")
}

// DDD + número, sem o código do país (com 12 ou 13 dígitos, o 55 inicial é o do Brasil)
export function phoneDigits(value: string) {
  const digits = value.replace(/\D/g, "")
  return digits.length >= 12 && digits.startsWith("55") ? digits.slice(2) : digits
}

export function formatPhone(value: string) {
  const digits = phoneDigits(value).slice(0, 11)
  return digits
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(digits.length > 10 ? /(\d{5})(\d)/ : /(\d{4})(\d)/, "$1-$2")
}
