import { compileDescriptor, type IShape } from "@zerospin/shapes";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { mapValues } from "es-toolkit";

const stateRefSchema = Schema.Struct({
  $state: Schema.String,
});

/** Build an Effect element schema from component metadata (literal props + `$state` bindings). */
export function makeComponentSpecSchema<
  const TYPE extends string,
  const PROPS_SHAPE extends IShape,
>(componentMetadata: {
  type: TYPE;
  propsShape: PROPS_SHAPE;
  slots?: readonly string[];
  description?: string;
}) {
  const fields = mapValues(componentMetadata.propsShape, (descriptor) => {
    const { decodedSchema, defaultValue } = compileDescriptor(descriptor);
    const field = Schema.Union([decodedSchema, stateRefSchema]);
    if (descriptor.nullable === true) {
      const fallback = defaultValue === undefined ? Effect.succeed(null) : Effect.sync(defaultValue);
      return field.pipe(Schema.withDecodingDefaultTypeKey(fallback));
    }
    return field;
  });
  // json-render uses children for default content and reserves __proto__.
  const namedSlots = componentMetadata.slots?.filter((name) => name !== "default" && name !== "__proto__");
  const slots = Schema.Record(Schema.String, Schema.Array(Schema.String)).check(
    Schema.makeFilter((writtenSlots) => {
      const unknown = Object.keys(writtenSlots).find((name) => !namedSlots?.includes(name));
      return unknown === undefined || { path: [unknown], issue: "Unsupported named slot" };
    }),
  );

  return Schema.Struct({
    type: Schema.Literal(componentMetadata.type),
    // An empty Effect Struct allows arbitrary keys, even in strict decoding.
    props:
      Object.keys(fields).length === 0 ? Schema.Record(Schema.String, Schema.Never) : Schema.Struct(fields),
    children: Schema.optional(Schema.Array(Schema.String)),
    slots: Schema.optional(slots),
    visible: Schema.optional(Schema.Unknown),
    on: Schema.optional(Schema.Unknown),
    repeat: Schema.optional(Schema.Unknown),
    watch: Schema.optional(Schema.Unknown),
  });
}
