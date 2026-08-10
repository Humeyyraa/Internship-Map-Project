using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MapApi.Migrations
{
    /// <inheritdoc />
    public partial class AddGeometryPopupFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Color",
                table: "Polygons",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CoordinateInfo",
                table: "Polygons",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "Polygons",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Note",
                table: "Polygons",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Color",
                table: "Points",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CoordinateInfo",
                table: "Points",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "Points",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Note",
                table: "Points",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Color",
                table: "Lines",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CoordinateInfo",
                table: "Lines",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "Lines",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Note",
                table: "Lines",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Color",
                table: "Polygons");

            migrationBuilder.DropColumn(
                name: "CoordinateInfo",
                table: "Polygons");

            migrationBuilder.DropColumn(
                name: "Name",
                table: "Polygons");

            migrationBuilder.DropColumn(
                name: "Note",
                table: "Polygons");

            migrationBuilder.DropColumn(
                name: "Color",
                table: "Points");

            migrationBuilder.DropColumn(
                name: "CoordinateInfo",
                table: "Points");

            migrationBuilder.DropColumn(
                name: "Name",
                table: "Points");

            migrationBuilder.DropColumn(
                name: "Note",
                table: "Points");

            migrationBuilder.DropColumn(
                name: "Color",
                table: "Lines");

            migrationBuilder.DropColumn(
                name: "CoordinateInfo",
                table: "Lines");

            migrationBuilder.DropColumn(
                name: "Name",
                table: "Lines");

            migrationBuilder.DropColumn(
                name: "Note",
                table: "Lines");
        }
    }
}
