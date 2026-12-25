using Microsoft.UI.Xaml.Controls;
using ResumeStudio.Services;
using System.Text.Json;

namespace ResumeStudio;

public sealed partial class MainWindow
{
    private async Task ShowJobFlow()
    {
        Heading("求职助手","从收藏中优选岗位，核对简历并跟进投递。");
        int generation=navigationRevision;
        var jobs=api.Get<List<Job>>("favorites");
        var resumes=api.Get<List<Resume>>("resumes");
        var apps=api.Get<List<ApplicationRecord>>("applications");
        await Task.WhenAll(jobs,resumes,apps);
        if(!PageIsCurrent("flow",generation))return;
        var web=new WebView2 { DefaultBackgroundColor=Windows.UI.Color.FromArgb(0,0,0,0) };
        body.Children.Add(web);
        web.Unloaded+=(_,_)=>web.Close();
        await InitializeWeb(web);
        if(!PageIsCurrent("flow",generation))return;
        var core=web.CoreWebView2!;
        core.WebMessageReceived+=async (_,message)=>{
            if(message.Source!="about:blank"||!PageIsCurrent("flow",generation))return;
            using var json=JsonDocument.Parse(message.WebMessageAsJson);
            var root=json.RootElement;
            string? action=root.GetProperty("action").GetString();
            string? id=root.TryGetProperty("id",out var key)?key.GetString():null;
            if(action=="ready")
            {
                // Only expose fields used by the local UI. Exclude photos, contacts and snapshots.
                core.PostWebMessageAsJson(JsonSerializer.Serialize(new {
                    dark=darkStyle,
                    resumes=resumes.Result.Select(r=>new {r.Id,r.Title,profile=new {r.Profile.Name,r.Profile.Summary},sections=r.Sections.Where(s=>s.Visible).Select(s=>new {s.Title,s.Content})}),
                    favorites=jobs.Result.Select(j=>new {j.Id,j.Title,j.Company,j.Salary,j.Location,j.Source,j.Description,j.Tags,j.Url,j.CanonicalUrl}),
                    applications=apps.Result.Select(a=>new {a.Id,a.JobId,a.Title,a.Company,a.Url,a.Status,a.DeadlineAt,a.ResumeTitle})
                },BackendClient.Json));
                return;
            }
            await Run(async ()=>{
                if(action is "favorites" or "applications" or "jobs" or "templates")await Navigate(action);
                else if(action=="application"&&apps.Result.FirstOrDefault(a=>a.Id==id) is {} app)await EditApplication(app,"flow");
                else if(jobs.Result.FirstOrDefault(j=>j.Id==id) is {} job)
                {
                    if(action=="record")await EditJobApplication(job);
                    if(action=="favorite"){await EditFavorite(job,false);await RefreshPage("flow");}
                }
            });
        };
        web.NavigateToString(await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory,"Assets","Miuix","index.html")));
    }
}
