export type TNotificationResponse = {
  _id: string;
  recipient: string;
  type: string;
  payload: Record<string, unknown>;
  read: boolean;
  createdAt: string;
  updatedAt: string;
};
