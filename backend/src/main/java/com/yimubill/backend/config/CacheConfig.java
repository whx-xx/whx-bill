package com.yimubill.backend.config;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.PropertyAccessor;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.concurrent.ConcurrentMapCacheManager;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.GenericJackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Duration;

@Configuration
public class CacheConfig {

    private static final Logger log = LoggerFactory.getLogger(CacheConfig.class);

    private static final String[] CACHE_NAMES = {
            "accountList",
            "categoryList",
            "statsOverview",
            "statsTrend",
            "statsBreakdown"
    };

    @Bean
    public CacheManager cacheManager(RedisConnectionFactory redisConnectionFactory) {
        if (!isRedisAvailable(redisConnectionFactory)) {
            log.warn("Redis unavailable, falling back to in-memory cache manager");
            return new ConcurrentMapCacheManager(CACHE_NAMES);
        }

        return RedisCacheManager.builder(redisConnectionFactory)
                .cacheDefaults(redisCacheConfiguration(Duration.ofMinutes(10)))
                .withCacheConfiguration("accountList", redisCacheConfiguration(Duration.ofMinutes(30)))
                .withCacheConfiguration("categoryList", redisCacheConfiguration(Duration.ofMinutes(30)))
                .withCacheConfiguration("statsOverview", redisCacheConfiguration(Duration.ofMinutes(5)))
                .withCacheConfiguration("statsTrend", redisCacheConfiguration(Duration.ofMinutes(5)))
                .withCacheConfiguration("statsBreakdown", redisCacheConfiguration(Duration.ofMinutes(5)))
                .build();
    }

    @Bean
    public CacheErrorHandler cacheErrorHandler() {
        return new CacheErrorHandler() {
            @Override
            public void handleCacheGetError(RuntimeException exception, Cache cache, Object key) {
                log.debug("cache get failed for {}:{}", cache == null ? "unknown" : cache.getName(), key, exception);
            }

            @Override
            public void handleCachePutError(RuntimeException exception, Cache cache, Object key, Object value) {
                log.debug("cache put failed for {}:{}", cache == null ? "unknown" : cache.getName(), key, exception);
            }

            @Override
            public void handleCacheEvictError(RuntimeException exception, Cache cache, Object key) {
                log.debug("cache evict failed for {}:{}", cache == null ? "unknown" : cache.getName(), key, exception);
            }

            @Override
            public void handleCacheClearError(RuntimeException exception, Cache cache) {
                log.debug("cache clear failed for {}", cache == null ? "unknown" : cache.getName(), exception);
            }
        };
    }

    private RedisCacheConfiguration redisCacheConfiguration(Duration ttl) {
        ObjectMapper objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        objectMapper.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        objectMapper.setVisibility(PropertyAccessor.ALL, JsonAutoDetect.Visibility.ANY);

        GenericJackson2JsonRedisSerializer serializer = new GenericJackson2JsonRedisSerializer(objectMapper);
        return RedisCacheConfiguration.defaultCacheConfig()
                .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(serializer))
                .disableCachingNullValues()
                .entryTtl(ttl);
    }

    private boolean isRedisAvailable(RedisConnectionFactory redisConnectionFactory) {
        try {
            return redisConnectionFactory.getConnection().ping() != null;
        } catch (Exception ex) {
            return false;
        }
    }
}
