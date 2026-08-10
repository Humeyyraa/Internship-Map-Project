using MapApi.DTOs;

namespace MapApi.Services
{
    public interface ILocationAnalysisService
    {
        object Analyze(LocationAnalysisRequest request);
    }
}