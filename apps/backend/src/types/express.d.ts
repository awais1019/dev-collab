import { HydratedDocument } from "mongoose";
import { TTeam } from "../models/team.model.ts";
import type { TAccessTokenPayload } from "../utils/jwt.js";

declare global {
  namespace Express {
    interface Request {
      user?: TAccessTokenPayload;
      team?: HydratedDocument<TTeam>;
    }
  }
}

export {};
