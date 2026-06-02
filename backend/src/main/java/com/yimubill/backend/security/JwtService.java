package com.yimubill.backend.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import java.util.UUID;

@Service
public class JwtService {

    @Value("${app.jwt.secret}")
    private String secret;

    @Value("${app.jwt.access-expire-minutes}")
    private long accessExpireMinutes;

    @Value("${app.jwt.refresh-expire-days}")
    private long refreshExpireDays;

    public String generateAccessToken(Long userId, String login) {
        Instant now = Instant.now();
        return Jwts.builder()
                .claims(Map.of("uid", userId, "login", login, "type", "access", "jti", UUID.randomUUID().toString()))
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(accessExpireMinutes * 60)))
                .signWith(getKey())
                .compact();
    }

    public String generateRefreshToken(Long userId, String login) {
        Instant now = Instant.now();
        return Jwts.builder()
                .claims(Map.of("uid", userId, "login", login, "type", "refresh", "jti", UUID.randomUUID().toString()))
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(refreshExpireDays * 24 * 3600)))
                .signWith(getKey())
                .compact();
    }

    public Claims parseToken(String token) {
        return Jwts.parser().verifyWith(getKey()).build().parseSignedClaims(token).getPayload();
    }

    public long getAccessExpireSeconds() {
        return accessExpireMinutes * 60;
    }

    private SecretKey getKey() {
        byte[] keyBytes;
        if (secret.matches("^[A-Za-z0-9+/=]+$") && secret.length() % 4 == 0) {
            try {
                keyBytes = Decoders.BASE64.decode(secret);
                return Keys.hmacShaKeyFor(keyBytes);
            } catch (Exception ignored) {
            }
        }
        keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        return Keys.hmacShaKeyFor(keyBytes);
    }
}
