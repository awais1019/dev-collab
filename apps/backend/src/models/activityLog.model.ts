import { Schema, model, Types } from 'mongoose';

export type TActivityLog = {
  _id: Types.ObjectId;
  entityType: 'Task' | 'Project' | 'Team' | 'Comment';
  entityId: Types.ObjectId;
  action: string;
  actor: Types.ObjectId;
  actorName: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
};

const activityLogSchema = new Schema<TActivityLog>(
  {
    entityType: {
      type: String,
      enum: ['Task', 'Project', 'Team', 'Comment'],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId, required: true },
    action: { type: String, required: true, maxlength: 100 },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

activityLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

export const ActivityLog = model<TActivityLog>('ActivityLog', activityLogSchema);