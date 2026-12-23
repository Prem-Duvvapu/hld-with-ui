package com.hld.replication;

import java.util.List;

/** Metadata and actual Java presets, without a second executable scenario catalog. */
public record ReplicationDescriptor(String id, String title, String kind, String schemaVersion,
        String modelVersion, String description, String defaultPresetId, ReplicationLimits limits,
        List<ReplicationPresets.Preset> presets, List<String> assumptions) {
    public ReplicationDescriptor {
        presets = List.copyOf(presets);
        assumptions = List.copyOf(assumptions);
    }
}
