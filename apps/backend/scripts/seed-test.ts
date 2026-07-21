import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../src/models/user.model.js';
import { Team } from '../src/models/team.model.js';
import { Project } from '../src/models/project.model.js';
import { Task } from '../src/models/task.model.js';
import { Comment } from '../src/models/comment.model.js';
import { ActivityLog } from '../src/models/activityLog.model.js';
import { Notification } from '../src/models/notification.model.js';

async function seed() {
  await mongoose.connect(process.env.MONGO_URI as string);
  console.log('Connected. Clearing old seed data...');

  // wipe collections so this script is safely re-runnable
  await Promise.all([
    User.deleteMany({}),
    Team.deleteMany({}),
    Project.deleteMany({}),
    Task.deleteMany({}),
    Comment.deleteMany({}),
    ActivityLog.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  const user = await User.create({
    name: 'Awais',
    email: 'awais@test.com',
    passwordHash: 'fake-hash-for-seed-only',
  });
  console.log('User created:', user._id.toString());

  const team = await Team.create({
    name: 'Core Team',
    owner: user._id,
    members: [{ user: user._id, role: 'admin' }],
  });
  console.log('Team created:', team._id.toString());

  const project = await Project.create({
    title: 'Dev Collab Platform',
    description: 'Portfolio project',
    team: team._id,
    owner: user._id,
  });
  console.log('Project created:', project._id.toString());

  const task = await Task.create({
    title: 'Set up seed script',
    project: project._id,
    assignees: [user._id],
  });
  console.log('Task created:', task._id.toString());

  const comment = await Comment.create({
    task: task._id,
    author: user._id,
    body: 'This is a seeded test comment.',
  });
  console.log('Comment created:', comment._id.toString());

  const activityLog = await ActivityLog.create({
    entityType: 'Task',
    entityId: task._id,
    action: 'created',
    actor: user._id,
    actorName: user.name,
    metadata: { source: 'seed-script' },
  });
  console.log('ActivityLog created:', activityLog._id.toString());

  const notification = await Notification.create({
    recipient: user._id,
    type: 'task_assigned',
    payload: { taskId: task._id.toString() },
  });
  console.log('Notification created:', notification._id.toString());

  console.log('\n--- Verifying populate() chains ---\n');

  const populatedTask = await Task.findById(task._id)
    .populate('project')
    .populate('assignees');
  console.log('Task -> project title:', (populatedTask?.project as any).title);
  console.log('Task -> assignees[0] name:', (populatedTask?.assignees[0] as any).name);

  const populatedComment = await Comment.findById(comment._id)
    .populate('task')
    .populate('author');
  console.log('Comment -> author name:', (populatedComment?.author as any).name);
  console.log('Comment -> task title:', (populatedComment?.task as any).title);

  const populatedTeam = await Team.findById(team._id)
    .populate('owner')
    .populate('members.user');
  console.log('Team -> owner name:', (populatedTeam?.owner as any).name);
  console.log('Team -> members[0].user name:', (populatedTeam?.members[0]?.user as any).name);

  const populatedNotification = await Notification.findById(notification._id).populate('recipient');
  console.log('Notification -> recipient name:', (populatedNotification?.recipient as any).name);

  console.log('\n✅ All references resolved successfully.');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});