import { primitives } from "@zerospin/shapes";
import * as Schema from "effect/Schema";
import { regexes } from "zod";

import { defineComponentMetadata } from "../../../../definition/defineComponentMetadata";

export const activityCalendarComponentMetadata = defineComponentMetadata({
  type: "ActivityCalendar",
  propsShape: {
    contributions: primitives.json({
      schema: Schema.mutable(
        Schema.Array(
          Schema.Struct({
            date: Schema.String.check(Schema.isPattern(regexes.date, {
              message: "Expected a valid calendar date (YYYY-MM-DD)",
            })),
            count: Schema.Int,
            level: Schema.Literals([0, 1, 2, 3, 4]),
          }),
        ).check(Schema.isMinLength(1, { message: "Expected at least one contribution" })),
      ),
    }),
  },
  description:
    'GitHub contribution calendar. Bind contributions with { "$state": "/contributions" }. Do not invent empty arrays.',
});
