# No official Scala image: JDK + the Scala 2.13 distribution.
FROM eclipse-temurin:21-jdk
ARG SCALA_VERSION=2.13.14
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
 && curl -fsSL https://downloads.lightbend.com/scala/${SCALA_VERSION}/scala-${SCALA_VERSION}.tgz | tar -xz -C /opt \
 && ln -s /opt/scala-${SCALA_VERSION} /opt/scala && apt-get purge -y curl && rm -rf /var/lib/apt/lists/*
ENV PATH="/opt/scala/bin:${PATH}"
