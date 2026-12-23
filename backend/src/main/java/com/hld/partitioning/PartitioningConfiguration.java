package com.hld.partitioning;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Registration shares only a stateless facade; each run owns its mutable execution. */
@Configuration(proxyBeanMethods = false)
public class PartitioningConfiguration {
    @Bean
    public PartitioningSimulator partitioningSimulator() { return new PartitioningSimulator(); }
}
