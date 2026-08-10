namespace MapApi.DTOs
{
    public class LocationAnalysisRequest
    {
        public string PolygonWkt { get; set; } = "";

        public List<LocationAnalysisCriterionDto> Criteria { get; set; }
            = new List<LocationAnalysisCriterionDto>();
    }
}