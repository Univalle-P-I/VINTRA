import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LoginPage from './LoginPage'
import { ApiError } from './api/client'
import { login, requestPasswordReset, resetPassword } from './auth/auth-api'

vi.mock('./auth/auth-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./auth/auth-api')>()),
  login: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}))

const loginMock = vi.mocked(login)
const requestPasswordResetMock = vi.mocked(requestPasswordReset)
const resetPasswordMock = vi.mocked(resetPassword)
const operador = { id: 'u-1', firstName: 'Wainer', lastName: 'Arroyo', roles: ['OP' as const] }

async function fillAndSubmit(email = 'operador@vintra.test', password = 'Clave-1!') {
  const user = userEvent.setup()
  if (email) await user.type(screen.getByLabelText(/correo electrónico/i), email)
  if (password) await user.type(screen.getByLabelText('Contraseña'), password)
  await user.click(screen.getByRole('button', { name: /iniciar sesión/i }))
  return user
}

describe('LoginPage', () => {
  beforeEach(() => {
    loginMock.mockReset()
    requestPasswordResetMock.mockReset().mockResolvedValue(undefined)
    resetPasswordMock.mockReset().mockResolvedValue(undefined)
    window.history.replaceState(null, '', '/')
  })

  it('muestra el formulario de correo y contraseña, sin selector de perfil', () => {
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Hola de nuevo' })).toBeInTheDocument()
    expect(screen.getByLabelText(/correo electrónico/i)).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument()
    // El rol lo decide el backend: la pantalla ya no ofrece elegirlo.
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
  })

  it('no muestra errores antes de enviar el formulario', () => {
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('inicia sesión con la API y entrega el rol que devuelve el backend', async () => {
    loginMock.mockResolvedValue(operador)
    const onLogin = vi.fn()
    render(<LoginPage onHome={vi.fn()} onLogin={onLogin} />)

    await fillAndSubmit()

    expect(loginMock).toHaveBeenCalledExactlyOnceWith('operador@vintra.test', 'Clave-1!')
    expect(onLogin).toHaveBeenCalledExactlyOnceWith({ role: 'ops', user: operador })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('muestra un mensaje claro cuando las credenciales son incorrectas', async () => {
    loginMock.mockRejectedValue(new ApiError(401, 'AUTHENTICATION_REQUIRED'))
    const onLogin = vi.fn()
    render(<LoginPage onHome={vi.fn()} onLogin={onLogin} />)

    await fillAndSubmit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.')
    expect(onLogin).not.toHaveBeenCalled()
  })

  it('avisa cuando no hay conexión con el servidor', async () => {
    loginMock.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR'))
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await fillAndSubmit()

    expect(await screen.findByRole('alert')).toHaveTextContent(/no se pudo conectar/i)
  })

  it('rechaza una cuenta sin perfiles habilitados', async () => {
    loginMock.mockResolvedValue({ ...operador, roles: [] })
    const onLogin = vi.fn()
    render(<LoginPage onHome={vi.fn()} onLogin={onLogin} />)

    await fillAndSubmit()

    expect(await screen.findByRole('alert')).toHaveTextContent(/no tiene un perfil habilitado/i)
    expect(onLogin).not.toHaveBeenCalled()
  })

  it('deshabilita el botón mientras espera la respuesta', async () => {
    loginMock.mockReturnValue(new Promise(() => {}))
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await fillAndSubmit()

    expect(screen.getByRole('button', { name: /ingresando/i })).toBeDisabled()
  })

  it('muestra un mensaje cuando el correo está vacío', async () => {
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await fillAndSubmit('', 'Clave-1!')

    expect(screen.getByText('Ingresa tu correo y contraseña para continuar.')).toBeInTheDocument()
    expect(loginMock).not.toHaveBeenCalled()
  })

  it('marca como inválido solo el campo vacío', async () => {
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await fillAndSubmit('alguien@example.org', '')

    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/correo electrónico/i)).not.toHaveAttribute('aria-invalid')
    expect(loginMock).not.toHaveBeenCalled()
  })

  it('muestra el aviso recibido, por ejemplo de sesión expirada', () => {
    render(<LoginPage notice="Tu sesión expiró." onHome={vi.fn()} onLogin={vi.fn()} />)

    expect(screen.getByRole('status')).toHaveTextContent('Tu sesión expiró.')
  })

  it('ejecuta onHome al pulsar el botón de inicio', async () => {
    const user = userEvent.setup()
    const onHome = vi.fn()
    render(<LoginPage onHome={onHome} onLogin={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /volver a la página de inicio/i }))

    expect(onHome).toHaveBeenCalledOnce()
  })

  it('permite mostrar y ocultar la contraseña', async () => {
    const user = userEvent.setup()
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    const input = screen.getByLabelText('Contraseña')
    expect(input).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(input).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(input).toHaveAttribute('type', 'password')
  })

  it('vuelve al inicio también desde el enlace de arriba a la derecha', async () => {
    const user = userEvent.setup()
    const onHome = vi.fn()
    render(<LoginPage onHome={onHome} onLogin={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Volver al inicio' }))

    expect(onHome).toHaveBeenCalledOnce()
  })

  it('permite solicitar un enlace y mantiene la creación de cuentas en administración', async () => {
    const user = userEvent.setup()
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /Restablécela aquí/i }))
    expect(screen.getByRole('heading', { name: 'Recupera tu acceso' })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/correo electrónico/i), 'operador@vintra.test')
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))

    expect(requestPasswordResetMock).toHaveBeenCalledExactlyOnceWith('operador@vintra.test')
    expect(await screen.findByRole('status')).toHaveTextContent(/Si el correo corresponde a una cuenta/i)
    await user.click(screen.getAllByRole('button', { name: 'Volver a iniciar sesión' })[0])
    expect(screen.getByText('La crea la administración de VINTRA.')).toBeInTheDocument()
  })

  it('lee el token inicial del enlace y permite establecer una contraseña', async () => {
    window.history.replaceState(null, '', '/#resetToken=initial-token')
    const user = userEvent.setup()
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Establece tu contraseña' })).toBeInTheDocument()
    expect(window.location.hash).toBe('')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'StrongPass1!')
    await user.type(screen.getByLabelText('Confirma la contraseña'), 'StrongPass1!')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    expect(resetPasswordMock).toHaveBeenCalledExactlyOnceWith('initial-token', 'StrongPass1!')
    expect(await screen.findByRole('status')).toHaveTextContent(/Ya puedes iniciar sesión/i)
  })

  it('no cuenta una letra acentuada como símbolo de contraseña', async () => {
    window.history.replaceState(null, '', '/#resetToken=initial-token')
    const user = userEvent.setup()
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await user.type(screen.getByLabelText('Nueva contraseña'), 'Contraseña1')
    await user.type(screen.getByLabelText('Confirma la contraseña'), 'Contraseña1')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/número y símbolo/i)
    expect(resetPasswordMock).not.toHaveBeenCalled()
  })

  it('muestra el error 400 del servidor sin decir que el enlace venció', async () => {
    resetPasswordMock.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR'))
    window.history.replaceState(null, '', '/#resetToken=initial-token')
    const user = userEvent.setup()
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await user.type(screen.getByLabelText('Nueva contraseña'), 'StrongPass1!')
    await user.type(screen.getByLabelText('Confirma la contraseña'), 'StrongPass1!')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/datos con un formato no válido/i)
    expect(screen.queryByText(/enlace no es válido o ya venció/i)).not.toBeInTheDocument()
  })

  it('indica que el enlace venció cuando el backend rechaza el token', async () => {
    resetPasswordMock.mockRejectedValueOnce(new ApiError(401, 'AUTHENTICATION_REQUIRED'))
    window.history.replaceState(null, '', '/#resetToken=expired-token')
    const user = userEvent.setup()
    render(<LoginPage onHome={vi.fn()} onLogin={vi.fn()} />)

    await user.type(screen.getByLabelText('Nueva contraseña'), 'StrongPass1!')
    await user.type(screen.getByLabelText('Confirma la contraseña'), 'StrongPass1!')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/enlace no es válido o ya venció/i)
  })
})
