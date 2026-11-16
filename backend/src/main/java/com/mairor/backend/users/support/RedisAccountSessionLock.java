package com.mairor.backend.users.support;

import com.mairor.backend.common.error.BusinessException;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

/** Serializes successful logins for one account across backend instances. */
@Component
public class RedisAccountSessionLock {

  private static final Logger log = LoggerFactory.getLogger(RedisAccountSessionLock.class);
  private static final Duration LEASE = Duration.ofMinutes(2);
  private static final Duration WAIT = Duration.ofSeconds(3);
  private static final long RETRY_MILLIS = 25;
  private static final String KEY_PREFIX = "mairor:auth:account-login-lock:";
  private static final DefaultRedisScript<Long> RELEASE =
      new DefaultRedisScript<>(
          "if redis.call('get', KEYS[1]) == ARGV[1] then "
              + "return redis.call('del', KEYS[1]) else return 0 end",
          Long.class);

  private final StringRedisTemplate redis;

  public RedisAccountSessionLock(StringRedisTemplate redis) {
    this.redis = redis;
  }

  public <T> T withLock(UUID userId, Supplier<T> action) {
    String key = KEY_PREFIX + userId;
    String token = UUID.randomUUID().toString();
    long deadline = System.nanoTime() + WAIT.toNanos();
    while (!acquire(key, token)) {
      if (System.nanoTime() >= deadline) {
        throw BusinessException.tooManyRequests(1);
      }
      try {
        Thread.sleep(RETRY_MILLIS);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new BusinessException(
            org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
            "ACCOUNT_LOGIN_BUSY",
            "로그인 처리 중입니다. 잠시 후 다시 시도해 주세요.");
      }
    }

    try {
      return action.get();
    } finally {
      release(key, token);
    }
  }

  private boolean acquire(String key, String token) {
    return Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key, token, LEASE));
  }

  private void release(String key, String token) {
    try {
      redis.execute(RELEASE, List.of(key), token);
    } catch (RuntimeException e) {
      // The lease expires automatically. Do not turn a completed login into an error because
      // release failed.
      log.warn("Could not release account login lock; it will expire automatically");
      log.debug("Account login lock release failed", e);
    }
  }
}
