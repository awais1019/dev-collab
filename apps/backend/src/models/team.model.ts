import { Schema, model, Types } from "mongoose";

export type TTeamMember = {
  user: Types.ObjectId;
  role: "admin" | "member";
};

export type TTeam = {
  _id: Types.ObjectId;
  name: string;
  owner: Types.ObjectId;
  members: Types.DocumentArray<TTeamMember>;
  createdAt: Date;
  updatedAt: Date;
};

const teamSchema = new Schema<TTeam>(
  {
    name: { type: String, required: true, minlength: 2, maxlength: 100 },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    members: [
      {
        user: { type: Schema.Types.ObjectId, ref: "User", required: true },
        role: { type: String, enum: ["admin", "member"], default: "member" },
      },
    ],
  },
  { timestamps: true },
);

// hit on every team-list request ({"members.user": userId} in
// team.service.ts's listMyTeams) — unindexed until now.
teamSchema.index({ "members.user": 1 });

export const Team = model<TTeam>("Team", teamSchema);
