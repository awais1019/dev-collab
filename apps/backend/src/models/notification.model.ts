import { Schema, model, Types } from "mongoose";

export type TNotification = {
  _id: Types.ObjectId;
  recipient: Types.ObjectId;
  type: string;
  payload: Record<string, unknown>;
  read: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const notificationSchema = new Schema<TNotification>(
  {
    recipient: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, required: true, maxlength: 50 },
    payload: { type: Schema.Types.Mixed, default: {} },
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);

notificationSchema.index({ recipient: 1, read: 1 });

export const Notification = model<TNotification>(
  "Notification",
  notificationSchema,
);
