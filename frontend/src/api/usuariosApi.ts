import { client, unwrap } from "./client";
import type { RolCuenta } from "../lib/roles";

/** Cuenta del panel (organizador, entrenador o estadísticas). Solo ADMIN. */
export interface Usuario {
  id: number;
  nombre: string;
  username: string;
  rol: RolCuenta;
  activo: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface UsuarioInput {
  nombre: string;
  username: string;
  rol: RolCuenta;
  password?: string;
  activo?: boolean;
}

export const usuariosApi = {
  async list(): Promise<Usuario[]> {
    const res = await client.get<{ data: Usuario[] }>("/usuarios");
    return unwrap(res.data);
  },
  async create(input: UsuarioInput): Promise<Usuario> {
    const res = await client.post<{ data: Usuario }>("/usuarios", input);
    return unwrap(res.data);
  },
  async update(id: number, input: Partial<UsuarioInput>): Promise<Usuario> {
    const res = await client.put<{ data: Usuario }>(`/usuarios/${id}`, input);
    return unwrap(res.data);
  },
  async remove(id: number): Promise<void> {
    await client.delete(`/usuarios/${id}`);
  },
};
