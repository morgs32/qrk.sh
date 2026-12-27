import { makeServiceSessionDefinition } from "@zerospin/browser";
import { webIdentity } from "@qrk.sh/bricks/zerospin/webIdentity";
import { usernameV1 } from "@qrk.sh/zerospin/src/services/users/UsernameV1";
import { usernameFailureV1 } from "@qrk.sh/zerospin/src/services/users/UsernameFailureV1";

export const usersSessionDefinition = makeServiceSessionDefinition({
  systemName: "qrk-sh",
  serviceName: "users",
  serviceVersion: 1,
  actorName: "web",
  actorVersion: 1,
  sessionName: "usersSession",
  identity: webIdentity,
  models: { username: usernameV1, usernameFailure: usernameFailureV1 },
  contracts: {},
});
