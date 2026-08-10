using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MapApi.Migrations
{
    /// <inheritdoc />
    public partial class AddOsrmFieldsToRoutes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "DistanceMeters",
                table: "Routes",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "DurationSeconds",
                table: "Routes",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "RouteUpdatedDate",
                table: "Routes",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RouteWkt",
                table: "Routes",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DistanceMeters",
                table: "Routes");

            migrationBuilder.DropColumn(
                name: "DurationSeconds",
                table: "Routes");

            migrationBuilder.DropColumn(
                name: "RouteUpdatedDate",
                table: "Routes");

            migrationBuilder.DropColumn(
                name: "RouteWkt",
                table: "Routes");
        }
    }
}
