import { client } from "./client";

export interface LoginResponse {
  access_token: string;
  token_type: string;
}

export interface AdminIdentity {
  identity: string;
  role: string;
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
