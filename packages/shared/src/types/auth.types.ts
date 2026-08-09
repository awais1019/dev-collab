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

// register no longer auto-issues tokens — an account must be
// email-verified first, so this is all the client gets back.
export type TRegisterResponse = {
  message: string;
  email: string;
};

export type TMeResponse = {
  user: TAuthUser;
};

export type TRefreshResponse = {
  accessToken: string;
};
