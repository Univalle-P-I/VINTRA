import type { Driver, User } from "./api/types"

/**
 * Nombre visible de un conductor. `GET /users` solo lo puede consultar ADMIN;
 * sin la cuenta (por ejemplo, para el jefe de operaciones) se muestra el final
 * del id de la cuenta, el mismo que aparece en Gestión de operación.
 */
export function driverName(driver: Driver, accounts: ReadonlyMap<string, User>): string {
  const account = accounts.get(driver.userAccountId)
  return account ? `${account.firstName} ${account.lastName}` : `Conductor ${driver.userAccountId.slice(-8)}`
}

/**
 * Cuentas que pueden registrarse como conductor: de `accounts` (consultadas con
 * `userRole=DRIVER`), las activas que aún no tienen fila en `driver`, ni activa
 * ni inactiva. El backend no impide registrar dos veces la misma cuenta.
 */
export function registrableAccounts(accounts: readonly User[], drivers: readonly Driver[]): User[] {
  const registered = new Set(drivers.map((driver) => driver.userAccountId))
  return accounts.filter((account) => account.isActive && account.userStatus === "ACTIVE" && !registered.has(account.id))
}
