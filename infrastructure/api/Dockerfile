# syntax=docker/dockerfile:1.7
# Build context: repository root (see infrastructure/docker-compose.yml).

# ---------- build ----------
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /workspace

# Warm the dependency cache before copying sources so code changes do not re-download the world.
COPY apps/api/.mvn .mvn
COPY apps/api/mvnw apps/api/pom.xml ./
# The executable bit is lost when the build context comes from a Windows checkout.
RUN chmod +x mvnw
RUN --mount=type=cache,target=/root/.m2 ./mvnw -q -ntp dependency:go-offline

COPY apps/api/src src
RUN --mount=type=cache,target=/root/.m2 ./mvnw -q -ntp package -DskipTests \
    && java -Djarmode=tools -jar target/*.jar extract --layers --launcher --destination extracted

# ---------- runtime ----------
FROM eclipse-temurin:21-jre-alpine AS runtime

RUN addgroup -S -g 10001 app && adduser -S -u 10001 -G app -h /app app \
    && apk add --no-cache tzdata wget
ENV TZ=UTC LANG=C.UTF-8
WORKDIR /app

# Layers ordered from least to most volatile for better image caching.
COPY --from=build --chown=app:app /workspace/extracted/dependencies/ ./
COPY --from=build --chown=app:app /workspace/extracted/spring-boot-loader/ ./
COPY --from=build --chown=app:app /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build --chown=app:app /workspace/extracted/application/ ./

USER 10001:10001
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
    CMD wget -q -O /dev/null http://localhost:8080/actuator/health || exit 1

ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
