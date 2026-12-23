package com.hld.partitioning;

import static com.hld.partitioning.PartitioningInput.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Original teaching programs over an invented orders table; customers and days are illustrative. */
public final class PartitioningPresets {
    private PartitioningPresets() {}

    /** Prediction prompts shown before a run; they describe, never compute, outcomes. */
    private static final Map<String, String> QUESTIONS = Map.of(
            "range-day-locality", "Days are split into four ranges. How many partitions must the day 120–180 query visit, and how many must a lookup by customer 42 visit?",
            "hash-day-scatter", "The same table is hashed on day. How many partitions does the same day 120–180 query visit now, and why?",
            "range-new-days", "Six orders arrive for days 361–366 under range placement on day. Which partition receives them?",
            "hash-new-days", "The same six new days are hashed on day. Will every partition receive exactly the same number of inserts?",
            "hot-customer", "Customer 7 receives 600 lookups while three others receive 40 each. Which partition does the most work, and roughly what share?",
            "hot-customer-more-partitions", "Resharding from four to six hash partitions: how many records move, and do customer 7's 600 lookups spread out?",
            "range-split", "The last day range is split at day 340. Which records move, and how many partitions does the day 330–365 query visit afterwards?",
            "hash-four-to-five", "Hash partitions grow from four to five. Out of 12 records, roughly how many change partition?",
            "change-partition-key", "The key changes from day ranges to customer hash. Which request becomes local, and which becomes a broadcast?");

    public record Preset(String id, String title, String question, PartitioningInput input) {}

    /** Twelve orders: customer 7 and 42 each own two; days spread across 12–360. */
    public static final List<RecordSpec> ORDERS = List.of(
            order("order-01", 7, 12), order("order-02", 7, 48), order("order-03", 15, 95),
            order("order-04", 23, 130), order("order-05", 42, 170), order("order-06", 42, 215),
            order("order-07", 58, 260), order("order-08", 61, 300), order("order-09", 77, 340),
            order("order-10", 84, 360), order("order-11", 90, 20), order("order-12", 99, 150));

    public static final Layout DAY_RANGES = range(KeyField.DAY, 100, 200, 300);
    public static final Layout DAY_HASH = hash(KeyField.DAY, 4);
    public static final Layout CUSTOMER_HASH = hash(KeyField.CUSTOMER, 4);

    public static List<Preset> all() {
        return List.of(
            preset("range-day-locality", "Range on day keeps a day range on one partition", DAY_RANGES,
                    scan("recent-orders", KeyField.DAY, 120, 180, 50), point("customer-orders", KeyField.CUSTOMER, 42, 20),
                    point("one-day", KeyField.DAY, 215, 10)),
            preset("hash-day-scatter", "Hash on day scatters the same day range", DAY_HASH,
                    scan("recent-orders", KeyField.DAY, 120, 180, 50), point("customer-orders", KeyField.CUSTOMER, 42, 20),
                    point("one-day", KeyField.DAY, 215, 10)),
            preset("range-new-days", "New days pile onto the last range", DAY_RANGES, newDays()),
            preset("hash-new-days", "Hashing spreads the same new days", DAY_HASH, newDays()),
            preset("hot-customer", "One busy customer heats one partition", CUSTOMER_HASH, hotCustomer("")),
            preset("hot-customer-more-partitions", "More partitions do not split one hot key", CUSTOMER_HASH,
                    concat(hotCustomer("before-"), List.of(reshard("grow-to-six", hash(KeyField.CUSTOMER, 6))),
                            hotCustomer("after-"))),
            preset("range-split", "Splitting one range moves only that range's records", DAY_RANGES,
                    scan("late-orders-before", KeyField.DAY, 330, 365, 10),
                    reshard("split-last", range(KeyField.DAY, 100, 200, 300, 340)),
                    scan("late-orders-after", KeyField.DAY, 330, 365, 10)),
            preset("hash-four-to-five", "Changing the hash count moves most records", CUSTOMER_HASH,
                    point("lookup-before", KeyField.CUSTOMER, 58, 5), reshard("grow-to-five", hash(KeyField.CUSTOMER, 5)),
                    point("lookup-after", KeyField.CUSTOMER, 58, 5)),
            preset("change-partition-key", "Changing the key changes which requests stay local", DAY_RANGES,
                    point("customer-before", KeyField.CUSTOMER, 42, 20), scan("days-before", KeyField.DAY, 120, 180, 20),
                    reshard("key-by-customer", CUSTOMER_HASH),
                    point("customer-after", KeyField.CUSTOMER, 42, 20), scan("days-after", KeyField.DAY, 120, 180, 20)));
    }

    public static PartitioningInput input(Layout layout, Step... steps) {
        return new PartitioningInput(SCHEMA_VERSION, MODEL_VERSION, ORDERS, layout, List.of(steps));
    }

    public static Preset preset(String id) {
        return all().stream().filter(p -> p.id().equals(id)).findFirst().orElseThrow();
    }

    static Preset preset(String id, String title, Layout layout, Step... steps) {
        return new Preset(id, title, QUESTIONS.get(id), input(layout, steps));
    }

    static Preset preset(String id, String title, Layout layout, List<Step> steps) {
        return preset(id, title, layout, steps.toArray(Step[]::new));
    }

    static List<Step> newDays() {
        var steps = new ArrayList<Step>();
        for (int day = 361; day <= 366; day++) steps.add(insert("insert-" + day, "order-" + day, 30 + day % 7, day));
        return steps;
    }

    static List<Step> hotCustomer(String prefix) {
        return List.of(point(prefix + "busy-customer", KeyField.CUSTOMER, 7, 600),
                point(prefix + "customer-15", KeyField.CUSTOMER, 15, 40), point(prefix + "customer-42", KeyField.CUSTOMER, 42, 40),
                point(prefix + "customer-84", KeyField.CUSTOMER, 84, 40));
    }

    static List<Step> concat(List<Step> first, List<Step> second, List<Step> third) {
        var all = new ArrayList<Step>(first); all.addAll(second); all.addAll(third);
        return all;
    }

    public static RecordSpec order(String id, int customer, int day) { return new RecordSpec(id, customer, day); }

    public static Layout hash(KeyField field, int partitions) {
        var specs = new ArrayList<PartitionSpec>();
        for (int i = 1; i <= partitions; i++) specs.add(new PartitionSpec("p" + i, null));
        return new Layout(field, Strategy.HASH, specs);
    }

    /** Bounds are ascending exclusive uppers; the partition after the last bound owns the rest. */
    public static Layout range(KeyField field, int... bounds) {
        var specs = new ArrayList<PartitionSpec>();
        for (int i = 0; i < bounds.length; i++) specs.add(new PartitionSpec("p" + (i + 1), bounds[i]));
        specs.add(new PartitionSpec("p" + (bounds.length + 1), null));
        return new Layout(field, Strategy.RANGE, specs);
    }

    public static Step point(String id, KeyField field, int value, int count) {
        return new Step(id, StepKind.POINT, field, value, null, null, count, null, null);
    }

    public static Step scan(String id, KeyField field, int from, int to, int count) {
        return new Step(id, StepKind.RANGE_SCAN, field, null, from, to, count, null, null);
    }

    public static Step insert(String id, String recordId, int customer, int day) {
        return new Step(id, StepKind.INSERT, null, null, null, null, null, order(recordId, customer, day), null);
    }

    public static Step reshard(String id, Layout layout) {
        return new Step(id, StepKind.RESHARD, null, null, null, null, null, null, layout);
    }
}
