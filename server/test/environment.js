// Load the driver in Node's own realm so Jest does not clone BSON metadata.
const { TestEnvironment } = require("jest-environment-node");
class DatabaseEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    this.global.fiestaMongoose = new (require("mongoose").Mongoose)();
  }
}
module.exports = DatabaseEnvironment;
