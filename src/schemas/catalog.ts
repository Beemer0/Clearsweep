/**
 * The content catalog's Zod schemas and TypeScript types (docs/SCHEMA.md), in one import:
 *
 *   import { VehicleProfileSchema, type VehicleProfile } from "@/schemas/catalog";
 *
 * Each entity lives in its own module in this folder; this file re-exports them all.
 */
export * from "./aliases";
export * from "./baseline";
export * from "./enum-schemas";
export * from "./enums";
export * from "./issues";
export * from "./platform";
export * from "./primitives";
export * from "./registry";
export * from "./source";
export * from "./vehicle";
export * from "./void";
