import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { base64Decode, base64Encode } from "@bufbuild/protobuf/wire";
import {
  EditorMode,
  type Program,
  ProgramSchema,
} from "codepad-proto/program_pb.js";

import type { MessageInitShape } from "@bufbuild/protobuf";

export { EditorMode };
export type { Program };

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const body = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream();
  return new Uint8Array(
    await new Response(body.pipeThrough(stream)).arrayBuffer(),
  );
}

export function joinSource(parts: readonly string[]): string {
  return parts.filter(Boolean).join("\n");
}

export function createProgram(
  fields: Record<string, string | EditorMode>,
): Program {
  return create(
    ProgramSchema,
    fields as MessageInitShape<typeof ProgramSchema>,
  );
}

export async function encodeProgram(program: Program): Promise<string> {
  const bytes = toBinary(ProgramSchema, program);
  return base64Encode(
    await pipe(bytes, new CompressionStream("deflate-raw")),
    "url",
  );
}

export async function decodeProgram(text: string): Promise<Program> {
  const bytes = base64Decode(text);
  return fromBinary(
    ProgramSchema,
    await pipe(bytes, new DecompressionStream("deflate-raw")),
  );
}
