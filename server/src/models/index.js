const { Schema, model } = require("mongoose");
const ref = (ref, required = true) => ({
  type: Schema.Types.ObjectId,
  ref,
  required,
});
const choice = (values, initial) => ({
  type: String,
  enum: values.split(" "),
  default: initial,
  required: true,
});
const str = { type: String, required: true, trim: true, maxlength: 500 };
const college = str;
const make = (name, fields, indexes = [], options = {}) => {
  const schema = new Schema(fields, { timestamps: true, ...options });
  for (const [keys, opts] of indexes) schema.index(keys, opts);
  return model(name, schema);
};
const ttl = (days) => [{ createdAt: 1 }, { expireAfterSeconds: 86400 * days }];
const unique = (keys) => [keys, { unique: true }];
const permissions =
  "approve_events manage_users manage_clubs manage_venues send_announcements view_analytics".split(
    " ",
  );
const User = make("User", {
  name: str,
  email: { ...str, lowercase: true, unique: true },
  passwordHash: { ...str, select: false },
  role: choice("super_admin admin member", "member"),
  permissions: [{ type: String, enum: permissions }],
  department: String,
  year: Number,
  college,
  notificationPrefs: {
    email: { type: Boolean, default: true },
    inApp: { type: Boolean, default: true },
  },
  isActive: { type: Boolean, default: true },
});
const Club = make("Club", {
  name: str,
  description: String,
  logo: String,
  college,
  isTrusted: { type: Boolean, default: false },
  createdBy: ref("User"),
});
// At most one leader. Creation and transfer must also maintain the lower bound.
const ClubMember = make(
  "ClubMember",
  {
    club: ref("Club"),
    user: ref("User"),
    role: choice("leader co_leader member", "member"),
    addedBy: ref("User"),
    joinedAt: { type: Date, default: Date.now },
  },
  [
    unique({ club: 1, user: 1 }),
    [
      { club: 1 },
      { unique: true, partialFilterExpression: { role: "leader" } },
    ],
  ],
);
const capacity = {
  type: Number,
  min: 1,
  required: true,
  validate: Number.isInteger,
};
const Venue = make("Venue", { name: str, capacity, location: str, college });
const date = { type: Date, required: true };
const Event = make(
  "Event",
  {
    title: str,
    description: String,
    poster: String,
    category: str,
    club: ref("Club"),
    venue: ref("Venue"),
    startTime: date,
    endTime: date,
    capacity,
    seatsTaken: { type: Number, min: 0, default: 0 },
    fee: { type: Number, min: 0, default: 0 },
    registrationDeadline: date,
    status: choice("pending approved rejected cancelled", "pending"),
    createdBy: ref("User"),
    college,
  },
  [[{ status: 1, startTime: 1 }], [{ club: 1 }]],
);
const pair = { event: ref("Event"), user: ref("User") };
const Registration = make(
  "Registration",
  {
    ...pair,
    status: choice("confirmed waitlisted cancelled"),
    qrToken: { type: String, select: false },
    checkedIn: { type: Boolean, default: false },
    checkedInAt: Date,
    paymentStatus: choice("pending paid waived refunded", "pending"),
  },
  [unique({ event: 1, user: 1 }), [{ event: 1, status: 1, createdAt: 1 }]],
);
const Feedback = make(
  "Feedback",
  {
    ...pair,
    rating: { ...capacity, max: 5 },
    comment: { type: String, maxlength: 2000 },
  },
  [unique({ event: 1, user: 1 })],
);
const Notification = make(
  "Notification",
  {
    user: ref("User"),
    type: str,
    message: str,
    read: { type: Boolean, default: false },
  },
  [ttl(90), [{ user: 1, createdAt: -1 }]],
);
const NotificationGroup = make("NotificationGroup", {
  name: str,
  channel: choice("whatsapp telegram"),
  inviteLink: {
    type: String,
    required: function () {
      return !this.groupRef;
    },
  },
  groupRef: String,
  createdBy: ref("User"),
  college,
});
const NotificationLog = make(
  "NotificationLog",
  {
    ref: str,
    channel: str,
    target: str,
    status: choice("queued sent failed", "queued"),
    error: String,
  },
  [ttl(90)],
);
const EmailJob = make(
  "EmailJob",
  {
    to: str,
    type: str,
    subject: str,
    html: { type: String, required: true, maxlength: 50000 },
    priority: { type: Number, enum: [1, 2, 3, 4], default: 2 },
    sendAfter: { type: Date, default: Date.now },
    status: choice("queued sent failed skipped", "queued"),
    attempts: { type: Number, default: 0 },
    error: String,
    completedAt: Date,
  },
  [
    [{ status: 1, priority: 1, sendAfter: 1 }],
    [{ completedAt: 1 }, { expireAfterSeconds: 2592000 }],
  ],
);
const AuditLog = make(
  "AuditLog",
  { actor: ref("User"), action: str, target: str, details: Schema.Types.Mixed },
  [ttl(365), [{ createdAt: -1 }]],
);
module.exports = {
  permissions,
  User,
  Club,
  ClubMember,
  Venue,
  Event,
  Registration,
  Feedback,
  Notification,
  NotificationGroup,
  NotificationLog,
  EmailJob,
  AuditLog,
};
