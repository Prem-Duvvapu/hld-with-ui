package com.hld.scaling;

import java.util.List;

/** Metadata and actual Java presets, without a second executable scenario catalog. */
public record ScalingStateDescriptor(String id, String title, String kind, String schemaVersion,
        String modelVersion, String description, String defaultPresetId, ScalingStateLimits limits,
        List<ScalingStatePresets.Preset> presets, List<String> assumptions) {
    public ScalingStateDescriptor {
        presets = List.copyOf(presets);
        assumptions = List.copyOf(assumptions);
    }
}
