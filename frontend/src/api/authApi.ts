import { client } from "./client";

export type Rol = "ADMIN" | "ORGANIZADOR" | "PLANILLERO" | "DELEGADO" | "ESTADISTICAS";

export interface LoginResponse {
  access_token: string;
  token_type: string;
  role: Rol;
}

export interface AdminIdentity {
  identity: string;
  role: Rol;
}

export const authApi = {
  async login(username: string, password: string): Promise<LoginResponse> {
    const res = await client.post<LoginResponse>("/auth/login", {
      username,
      password,
    });
    return res.data;
  },

  async me(): Promise<AdminIdentity> {
    const res = await client.get<AdminIdentity>("/protected/me");
    return res.data;
  },
};
