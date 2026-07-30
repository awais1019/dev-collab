import { Schema, model, Types } from "mongoose";

export type TProject = {
  _id: Types.ObjectId;
  title: string;
  description?: string;
  team: Types.ObjectId;
  owner: Types.ObjectId;
  status: "active" | "archived";
  createdAt: Date;
  updatedAt: Date;
};

const projectSchema = new Schema<TProject>(
  {
    title: { type: String, required: true, minlength: 2, maxlength: 150 },
    description: { type: String, maxlength: 2000 },
    team: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["active", "archived"], default: "active" },
  },
  { timestamps: true },
);

// used by team.service.ts's per-page projectCount aggregation
// ($match + $group on team) — unindexed until now.
projectSchema.index({ team: 1 });

export const Project = model<TProject>("Project", projectSchema);
