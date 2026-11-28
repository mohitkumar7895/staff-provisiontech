import { createMysqlModel } from "@/lib/mysqlModel";

export const ChatProfile = createMysqlModel({
  name: "ChatProfile",
  table: "chat_profiles",
  timestamps: true,
  columns: {
    employeeId: { type: "string", default: null },
    chatCode: { type: "string", required: true, trim: true, uppercase: true },
    displayName: { type: "string", required: true, trim: true },
    department: { type: "string", default: "", trim: true },
    role: { type: "string", default: "Employee" },
    mobileNumber: { type: "string", default: "", trim: true },
    email: { type: "string", default: "", trim: true, lowercase: true },
    inviteToken: { type: "string", default: null },
    isActive: { type: "boolean", default: true },
    hasJoined: { type: "boolean", default: false },
    pwaInstalled: { type: "boolean", default: false },
    joinedAt: { type: "date", default: null },
    chatOnly: { type: "boolean", default: false },
    contactMode: { type: "string", default: "all" },
    canCreateGroup: { type: "boolean", default: true },
    canUploadFiles: { type: "boolean", default: true },
    tokenVersion: { type: "number", default: 1 },
    lockToDevice: { type: "boolean", default: false },
    boundDeviceHash: { type: "string", default: null },
    accessPinHash: { type: "string", default: null },
    lastSeenAt: { type: "date", default: null },
    avatarColor: { type: "string", default: "#0891b2" },
  },
});

export const ChatContactPermission = createMysqlModel({
  name: "ChatContactPermission",
  table: "chat_contact_permissions",
  timestamps: false,
  columns: {
    ownerProfileId: { type: "string", ref: "ChatProfile", required: true },
    targetProfileId: { type: "string", ref: "ChatProfile", required: true },
    createdBy: { type: "string", default: "" },
    createdAt: { type: "date", default: () => new Date() },
  },
});

export const ChatConversation = createMysqlModel({
  name: "ChatConversation",
  table: "chat_conversations",
  timestamps: true,
  columns: {
    type: { type: "string", default: "direct" },
    title: { type: "string", default: "", trim: true },
    directKey: { type: "string", default: null },
    createdBy: { type: "string", required: true },
    lastMessageText: { type: "text", default: "" },
    lastMessageAt: { type: "date", default: null },
    lastSenderId: { type: "string", default: null },
    isArchived: { type: "boolean", default: false },
  },
});

export const ChatParticipant = createMysqlModel({
  name: "ChatParticipant",
  table: "chat_participants",
  timestamps: true,
  columns: {
    conversationId: { type: "string", ref: "ChatConversation", required: true },
    profileId: { type: "string", ref: "ChatProfile", required: true },
    isAdmin: { type: "boolean", default: false },
    lastReadAt: { type: "date", default: null },
    joinedAt: { type: "date", default: () => new Date() },
  },
});

export const ChatMessage = createMysqlModel({
  name: "ChatMessage",
  table: "chat_messages",
  timestamps: true,
  columns: {
    conversationId: { type: "string", ref: "ChatConversation", required: true },
    senderId: { type: "string", ref: "ChatProfile", required: true },
    senderName: { type: "string", required: true },
    senderCode: { type: "string", required: true },
    body: { type: "text", required: true },
    attachmentUrl: { type: "string", default: "" },
    attachmentName: { type: "string", default: "" },
    attachmentMime: { type: "string", default: "" },
    replyToId: { type: "string", default: null },
    replyPreview: { type: "string", default: "" },
    deletedAt: { type: "date", default: null },
    deletedBy: { type: "string", default: null },
  },
});
