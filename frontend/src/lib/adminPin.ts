// Dynamic Admin PIN: "2781" + zero-padded 2-digit day of month (e.g. 278127 on 27th, 278101 on 1st)
export const ADMIN_PIN_PREFIX = "2781";

export function getAdminPin(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, "0");
  return `${ADMIN_PIN_PREFIX}${day}`;
}

export function isValidAdminPin(pin: string, date: Date = new Date()): boolean {
  return pin.trim() === getAdminPin(date);
}
