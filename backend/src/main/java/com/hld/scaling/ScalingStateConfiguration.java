package com.hld.scaling;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Registration shares only a stateless facade; each run owns its mutable execution. */
@Configuration(proxyBeanMethods = false)
public class ScalingStateConfiguration {
    @Bean
    public ScalingStateSimulator scalingStateSimulator() { return new ScalingStateSimulator(); }
}
