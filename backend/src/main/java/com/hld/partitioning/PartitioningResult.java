package com.hld.partitioning;

import com.hld.partitioning.PartitioningInput.Layout;
import com.hld.partitioning.PartitioningInput.StepKind;
import java.util.List;

/** Every collection is owned; a snapshot never changes as a later step executes. */
public record PartitioningResult(String schemaVersion, String modelVersion, String simulationId, String status,
        PartitioningInput input, List<String> assumptions, State initialState, List<Event> events,
        State finalState, List<EpochSummary> epochs, Metrics metrics) {
    public PartitioningResult {
        assumptions = List.copyOf(assumptions); events = List.copyOf(events); epochs = List.copyOf(epochs);
    }

    /** TARGETED uses the partition key to choose owners; BROADCAST asks every partition by rule. */
    public enum Routing { TARGETED, BROADCAST, NOT_A_REQUEST }

    /** Range partitions report inclusive key bounds; hash partitions report their list position. */
    public record Partition(String id, Integer lowestKey, Integer highestKey, Integer hashBucket,
            List<String> recordIds, int visits) {
        public Partition { recordIds = List.copyOf(recordIds); }
    }

    /** {@code keyHash} is the unsigned fmix32 value, present only under HASH placement. */
    public record Placement(String recordId, int customer, int day, int keyValue, Long keyHash, String partitionId) {}

    public record KeyLoad(int keyValue, String partitionId, int units) {}

    public record State(int epoch, Layout layout, List<Partition> partitions, List<Placement> records,
            List<KeyLoad> keyLoads) {
        public State { partitions = List.copyOf(partitions); records = List.copyOf(records); keyLoads = List.copyOf(keyLoads); }
    }

    public record Move(String recordId, String fromPartitionId, String toPartitionId) {}

    public record Event(int sequence, String stepId, StepKind kind, Routing routing, List<String> routedPartitionIds,
            int fanOut, boolean crossPartition, int requestCount, int partitionVisits, List<String> matchedRecordIds,
            List<Move> moves, int recordsConsidered, String explanation, State postState) {
        public Event {
            routedPartitionIds = List.copyOf(routedPartitionIds); matchedRecordIds = List.copyOf(matchedRecordIds);
            moves = List.copyOf(moves);
        }
    }

    public record PartitionLoad(String partitionId, int visits, int records) {}

    /** One layout's load; a reshard closes it so loads from different layouts are never mixed. */
    public record EpochSummary(int epoch, Layout layout, String closedByStepId, List<PartitionLoad> partitions,
            int totalVisits, int hottestVisits, List<String> hottestPartitionIds, Integer peakToEvenPermille,
            List<KeyLoad> keyLoads) {
        public EpochSummary {
            partitions = List.copyOf(partitions); hottestPartitionIds = List.copyOf(hottestPartitionIds);
            keyLoads = List.copyOf(keyLoads);
        }
    }

    public record Metrics(int steps, int requestSteps, int reshardSteps, int requests, int singlePartitionRequests,
            int crossPartitionRequests, int partitionVisits, int insertedRecords, int movedRecords, int finalRecords) {}
}
