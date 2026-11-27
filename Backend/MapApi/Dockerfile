# --- Build ---
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY MapApi.csproj ./
RUN dotnet restore MapApi.csproj
COPY . ./
RUN dotnet publish MapApi.csproj -c Release -o /app/publish /p:UseAppHost=false

# --- Run ---
FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=build /app/publish ./
# Render, uygulamanın dinlemesi gereken portu PORT değişkeniyle verir.
ENV ASPNETCORE_ENVIRONMENT=Production
CMD ASPNETCORE_URLS=http://+:${PORT:-8080} dotnet MapApi.dll
