/**
 * Zod enums for the content schemas, built from the plain arrays in ./enums. Build-time only:
 * client components import ./enums, never this module (tests/build/client-imports.test.ts).
 */
import { z } from "zod";
import {
  ACCESS_LEVELS,
  BASELINE_IDS,
  BODY_TYPES,
  GENERIC_TOOLS,
  PIN_AREAS,
  PIN_SIDES,
  POWERTRAINS,
  SAFETY_HAZARDS,
  SOURCE_TYPES,
  VERIFICATION_LEVELS,
  VOID_CATEGORIES,
  ZONE_IDS,
} from "./enums";

export const ZoneIdSchema = z.enum(ZONE_IDS);
export const SafetyHazardSchema = z.enum(SAFETY_HAZARDS);
export const VerificationLevelSchema = z.enum(VERIFICATION_LEVELS);
export const PowertrainSchema = z.enum(POWERTRAINS);
export const BaselineIdSchema = z.enum(BASELINE_IDS);
export const BodyTypeSchema = z.enum(BODY_TYPES);
export const VoidCategorySchema = z.enum(VOID_CATEGORIES);
export const AccessLevelSchema = z.enum(ACCESS_LEVELS);
export const GenericToolSchema = z.enum(GENERIC_TOOLS);
export const SourceTypeSchema = z.enum(SOURCE_TYPES);
export const PinAreaSchema = z.enum(PIN_AREAS);
export const PinSideSchema = z.enum(PIN_SIDES);
