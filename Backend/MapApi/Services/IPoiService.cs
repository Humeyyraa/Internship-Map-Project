using MapApi.DTOs;

namespace MapApi.Services
{
    public interface IPoiService
    {
        object GetAllPois();

        object? GetPoiById(int id);

        object CreatePoi(PoiDto dto, int userId);

        bool UpdatePoi(int id, PoiDto dto, int userId);

        bool DeletePoi(int id, int userId);
    }
}