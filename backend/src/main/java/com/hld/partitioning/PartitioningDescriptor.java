package com.hld.partitioning;

import java.util.List;

/** Metadata and actual Java presets, without a second executable scenario catalog. */
public record PartitioningDescriptor(String id, String title, String kind, String schemaVersion,
        String modelVersion, String description, String defaultPresetId, PartitioningLimits limits,
        List<PartitioningPresets.Preset> presets, List<String> assumptions) {
    public PartitioningDescriptor {
        presets = List.copyOf(presets);
        assumptions = List.copyOf(assumptions);
    }
}
