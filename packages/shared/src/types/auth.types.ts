export type TAuthUser = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  avatarUrl?: string;
};

export type TAuthResponse = {
  user: TAuthUser;
  accessToken: string;
};

export type TMeResponse = {
  user: TAuthUser;
};

export type TRefreshResponse = {
  accessToken: string;
};
