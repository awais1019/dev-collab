import { Schema, model, Types } from "mongoose";

export type TUser = {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
  role: "user" | "admin";
  avatarUrl?: string;
  isActive: boolean;
  isEmailVerified: boolean;
  emailVerifyToken?: string;
  emailVerifyExpiry?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const userSchema = new Schema<TUser>(
  {
    name: { type: String, required: true, minlength: 2, maxlength: 50 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // optional — Google-only accounts have no password. select:false stays,
    // same as before.
    passwordHash: { type: String, select: false },
    // sparse: most users sign up with a password and have no googleId at
    // all, which would collide under a plain unique index
    googleId: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    avatarUrl: { type: String },
    isActive: { type: Boolean, default: true },
    isEmailVerified: { type: Boolean, default: false },
    // stores the SHA-256 hash of the raw token, never the raw value itself —
    // same pattern as RefreshToken.tokenHash. sparse: multiple verified
    // users all have this cleared to undefined, which would collide under a
    // plain unique index.
    emailVerifyToken: {
      type: String,
      select: false,
      sparse: true,
      unique: true,
    },
    emailVerifyExpiry: { type: Date, select: false },
  },
  { timestamps: true },
);

export const User = model<TUser>("User", userSchema);
