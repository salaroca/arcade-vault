// ≥8 chars, con minúscula, mayúscula, dígito y símbolo (no alfanumérico)
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
