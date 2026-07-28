import { HydratedDocument } from "mongoose";
import { TTeam } from "../models/team.model.ts";
import type { TAccessTokenPayload } from "../utils/jwt.js";
import { TProject } from "../models/project.model.ts";
import { TTask } from "../models/task.model.ts";
import { TComment } from "../models/comment.model.ts";
import { TNotification } from "../models/notification.model.ts";

declare global {
  namespace Express {
    interface Request {
      user?: TAccessTokenPayload;
      team?: HydratedDocument<TTeam>;
      project?: HydratedDocument<TProject>;
      task?: HydratedDocument<TTask>;
      comment?: HydratedDocument<TComment>;
      notification?: HydratedDocument<TNotification>;
    }
  }
}

export {};
