import { Schema, model, Types } from "mongoose";

export type TRefreshToken = {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  revoked: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const refreshTokenSchema = new Schema<TRefreshToken>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revoked: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// TTL index: MongoDB auto-deletes documents once expiresAt passes (0 = delete exactly at that time)
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshTokenSchema.index({ user: 1 });
// every /refresh and /logout call looks up {tokenHash} (auth.service.ts) —
// without this, both were a full collection scan on the hottest auth path.
refreshTokenSchema.index({ tokenHash: 1 });

export const RefreshToken = model<TRefreshToken>(
  "RefreshToken",
  refreshTokenSchema,
);
