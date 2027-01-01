import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  AestheticCraftAuditSummarySchema,
  AestheticPackSchema,
  AestheticProfileSchema,
} from './aesthetic';
import {
  ChoreographyParityReportSchema,
  DesignSystemContractSchema,
  MotionContractSchema,
  MotionCraftAuditSummarySchema,
} from './design-motion';
import { DesignIntentDocumentSchema } from './intent-ir';
import { ProjectProfileSchema } from './project-profile';
import { RawVisualDocumentSchema } from './raw-visual';
import {
  StudioContractsPayloadSchema,
  StudioSessionSchema,
} from './studio';
import {
  FastLoopReportSchema,
  HostRenderSnapshotSchema,
  HumanHandoffBriefSchema,
  InferredDecisionItemSchema,
} from './verification';

export function exportProtocolJsonSchemas() {
  return {
    RawVisualDocument: zodToJsonSchema(RawVisualDocumentSchema, 'RawVisualDocument'),
    DesignIntentDocument: zodToJsonSchema(DesignIntentDocumentSchema, 'DesignIntentDocument'),
    DesignSystemContract: zodToJsonSchema(DesignSystemContractSchema, 'DesignSystemContract'),
    MotionContract: zodToJsonSchema(MotionContractSchema, 'MotionContract'),
    MotionCraftAuditSummary: zodToJsonSchema(
      MotionCraftAuditSummarySchema,
      'MotionCraftAuditSummary'
    ),
    ChoreographyParityReport: zodToJsonSchema(
      ChoreographyParityReportSchema,
      'ChoreographyParityReport'
    ),
    ProjectProfile: zodToJsonSchema(ProjectProfileSchema, 'ProjectProfile'),
    FastLoopReport: zodToJsonSchema(FastLoopReportSchema, 'FastLoopReport'),
    HostRenderSnapshot: zodToJsonSchema(HostRenderSnapshotSchema, 'HostRenderSnapshot'),
    HumanHandoffBrief: zodToJsonSchema(HumanHandoffBriefSchema, 'HumanHandoffBrief'),
    InferredDecisionItem: zodToJsonSchema(
      InferredDecisionItemSchema,
      'InferredDecisionItem'
    ),
    StudioSession: zodToJsonSchema(StudioSessionSchema, 'StudioSession'),
    StudioContractsPayload: zodToJsonSchema(
      StudioContractsPayloadSchema,
      'StudioContractsPayload'
    ),
    AestheticProfile: zodToJsonSchema(AestheticProfileSchema, 'AestheticProfile'),
    AestheticPack: zodToJsonSchema(AestheticPackSchema, 'AestheticPack'),
    AestheticCraftAuditSummary: zodToJsonSchema(
      AestheticCraftAuditSummarySchema,
      'AestheticCraftAuditSummary'
    ),
  };
}
