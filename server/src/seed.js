const env = require("./config/env");
const db = require("mongoose");
const { User, Club, Venue, ClubMember, Event, AuditLog } = require("./models");
async function seed() {
  if (
    env.NODE_ENV === "production" ||
    !process.env.SEED_PASSWORD ||
    process.env.SEED_PASSWORD.length < 12
  )
    throw Error(
      "Use a development database and set SEED_PASSWORD to at least 12 characters",
    );
  await db.connect(env.MONGODB_URI);
  if (
    !/(_dev|_test)$/.test(db.connection.name) ||
    (await User.exists({})) ||
    (await Club.exists({}))
  )
    throw Error("Use an empty database ending in _dev or _test");
  await Promise.all(Object.values(db.models).map((m) => m.init()));
  const college = env.COLLEGE,
    passwordHash = await require("bcrypt").hash(process.env.SEED_PASSWORD, 11);
  await db.connection.transaction(async (session) => {
    const users = await User.insertMany(
      Array.from({ length: 203 }, (_, i) => ({
        name:
          ["Campus Director", "Event Admin", "Club Admin"][i] ||
          "Student " + (i - 2),
        email: "user" + i + "@example.org",
        passwordHash,
        college,
        role: i === 0 ? "super_admin" : i < 3 ? "admin" : "member",
        permissions:
          i === 1
            ? ["approve_events", "manage_venues", "view_analytics"]
            : i === 2
              ? ["manage_users", "manage_clubs", "send_announcements"]
              : [],
        year: 1 + (i % 4),
        department: ["Design", "Computing", "Arts"][i % 3],
      })),
      { session },
    );
    const createdBy = users[0]._id;
    for (let i = 0; i < 8; i++)
      await AuditLog.create(
        [
          {
            actor: createdBy,
            target: users[i].id,
            action: "Development seed",
            details: {
              role: users[i].role,
              permissions: users[i].permissions,
              leader: i >= 3,
            },
          },
        ],
        { session },
      );
    for (let i = 0; i < 5; i++) {
      const name = [
        "Sound Society",
        "Code Collective",
        "Fine Arts Club",
        "Sports Union",
        "Film Society",
      ][i];
      const [club] = await Club.create(
        [
          {
            name,
            college,
            createdBy,
            isTrusted: i % 2 === 0,
            description: name + " student community",
          },
        ],
        { session },
      );
      await ClubMember.create(
        [
          {
            club: club.id,
            user: users[i + 3].id,
            role: "leader",
            addedBy: createdBy,
          },
        ],
        { session },
      );
      const [venue] = await Venue.create(
        [
          {
            college,
            name: [
              "Amphitheatre",
              "Innovation Lab",
              "Studio 2",
              "East Court",
              "Cinema Hall",
            ][i],
            capacity: 160,
            location: "Block " + (i + 1),
          },
        ],
        { session },
      );
      for (let j = 0; j < 6; j++) {
        const start = new Date();
        start.setDate(start.getDate() + 2 + i + j * 5);
        start.setUTCHours(12, 30, 0, 0);
        await Event.create(
          [
            {
              title:
                [
                  "Indie after dark",
                  "Build in 24",
                  "Art in motion",
                  "Half-court jam",
                  "Frame by frame",
                ][i] + (j ? " • Vol. " + (j + 1) : ""),
              description:
                "A campus gathering hosted by " +
                name +
                ". Open to students from all departments.",
              club: club.id,
              venue: venue.id,
              college,
              createdBy: users[i + 3].id,
              status: j === 5 && !club.isTrusted ? "pending" : "approved",
              startTime: start,
              endTime: new Date(+start + 7200000),
              registrationDeadline: new Date(+start - 3600000),
              capacity: 60 + j * 10,
              category: ["Music", "Tech", "Art", "Sports", "Film"][i],
            },
          ],
          { session },
        );
      }
    }
  });
  console.log("Seeded 203 accounts, five clubs and 30 events");
}
module.exports=seed;
if(require.main===module)seed()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.disconnect());

