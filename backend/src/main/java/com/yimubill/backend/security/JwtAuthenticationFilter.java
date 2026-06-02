package com.yimubill.backend.security;

import com.yimubill.backend.mapper.UserMapper;
import com.yimubill.backend.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

@Component
@RequiredArgsConstructor
@Slf4j
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final UserMapper userMapper;
    private final Optional<StringRedisTemplate> redisTemplate;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");
        if (!StringUtils.hasText(authHeader) || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }
        String token = authHeader.substring(7);
        try {
            Claims claims = jwtService.parseToken(token);
            String type = claims.get("type", String.class);
            if (!"access".equals(type)) {
                filterChain.doFilter(request, response);
                return;
            }
            String jti = claims.get("jti", String.class);
            if (StringUtils.hasText(jti) && redisTemplate.isPresent()) {
                try {
                    Boolean blacklisted = redisTemplate.get().hasKey("jwt:blacklist:" + jti);
                    if (Boolean.TRUE.equals(blacklisted)) {
                        filterChain.doFilter(request, response);
                        return;
                    }
                } catch (Exception ex) {
                    // Redis is optional for local development; skip blacklist check if unavailable.
                    log.debug("redis unavailable, skip token blacklist check");
                }
            }
            Long uid = claims.get("uid", Long.class);
            if (uid == null) {
                filterChain.doFilter(request, response);
                return;
            }
            User user = userMapper.selectById(uid);
            if (user == null) {
                filterChain.doFilter(request, response);
                return;
            }
            AuthUser principal = new AuthUser(user.getId(), user.getLogin(), user.getPasswordHash());
            UsernamePasswordAuthenticationToken authentication =
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
            authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
            SecurityContextHolder.getContext().setAuthentication(authentication);
        } catch (JwtException ignored) {
        }
        filterChain.doFilter(request, response);
    }
}
