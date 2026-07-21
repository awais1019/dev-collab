import { Schema, model, Types } from 'mongoose';

export type TTask = {
  _id: Types.ObjectId;
  title: string;
  description?: string;
  project: Types.ObjectId;
  assignees: Types.ObjectId[];
  status: 'todo' | 'in-progress' | 'done';
  priority: number;
  dueDate?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const taskSchema = new Schema<TTask>(
  {
    title: { type: String, required: true, minlength: 2, maxlength: 150 },
    description: { type: String, maxlength: 5000 },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    assignees: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    status: {
      type: String,
      enum: ['todo', 'in-progress', 'done'],
      default: 'todo',
    },
    priority: { type: Number, min: 1, max: 5, default: 3 },
    dueDate: { type: Date },
  },
  { timestamps: true }
);

taskSchema.index({ project: 1, status: 1 });

export const Task = model<TTask>('Task', taskSchema);