FROM debian:bookworm-20260112-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    ca-certificates curl gnupg unzip && \
    rm -rf /var/lib/apt/lists/*

RUN install -m 0755 -d /etc/apt/keyrings && \
        curl -fsSL https://download.docker.com/linux/debian/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg && \
        chmod a+r /etc/apt/keyrings/docker.gpg && \
        echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/debian bookworm stable" \
            > /etc/apt/sources.list.d/docker.list && \
        apt-get update && \
        apt-get install -y docker-ce-cli && \
        rm -rf /var/lib/apt/lists/*

# Snyk
RUN curl https://static.snyk.io/cli/latest/snyk-linux -o snyk && \
    chmod +x ./snyk && \
    mv ./snyk /usr/local/bin/ 

# Bun
RUN curl -fsSL https://bun.com/install | bash

# SonarScanner CLI
RUN curl -fsSL https://binaries.sonarsource.com/Distribution/sonar-scanner-cli/sonar-scanner-cli-6.2.1.4610-linux-x64.zip -o sonar-scanner.zip && \
    unzip sonar-scanner.zip && \
    mv sonar-scanner-6.2.1.4610-linux-x64 /opt/sonar-scanner && \
    rm sonar-scanner.zip && \
    ln -s /opt/sonar-scanner/bin/sonar-scanner /usr/local/bin/sonar-scanner

ENV PATH="$PATH:/usr/local/bin:/opt/sonar-scanner/bin"

CMD [ "sleep", "infinity" ]
