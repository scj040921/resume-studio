using Microsoft.Graphics.Canvas.Geometry;
using ResumeStudio.Services;
using Microsoft.UI.Xaml.Hosting;
using Microsoft.UI.Composition;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Controls.Primitives;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Automation.Peers;
using Microsoft.UI.Xaml.Automation.Provider;
using Microsoft.UI.Xaml.Input;
using Microsoft.Web.WebView2.Core;
using System.Text.Json;
using Windows.Foundation;
using System.Runtime.CompilerServices;

namespace ResumeStudio;

public sealed partial class MainWindow
{
    private readonly Grid desktopRoot=new();
    private ControlSurface? desktopSurface,dialogSurface;
    private readonly DispatcherTimer controlsTimer=new(){Interval=TimeSpan.FromMilliseconds(40)};
    private bool scanning;
    private async Task StartControls()
    {
        desktopSurface=new(this,desktopRoot,shell);
        await desktopSurface.Start();
        controlsTimer.Tick+=async (_,_)=>{
            if(scanning||closing)return;
            scanning=true;
            try{
                var dialog=VisualTreeHelper.GetOpenPopupsForXamlRoot(shell.XamlRoot)
                    .Select(p=>p.Child is ContentDialog d?d:p.Child is UIElement e?InteractionElement<ContentDialog>(e,_=>true):null)
                    .FirstOrDefault(d=>d!=null);
                if(dialogSurface?.Target!=dialog){
                    dialogSurface?.Dispose();dialogSurface=null;
                    if(dialog!=null&&InteractionElement<Grid>(dialog,_=>true) is {} grid){
                        dialogSurface=new(this,grid,dialog);
                        await dialogSurface.Start();
                    }
                }
                desktopSurface?.Draw();
                dialogSurface?.Draw();
            }catch(Exception ex){System.Diagnostics.Debug.WriteLine(ex);}
            finally{scanning=false;}
        };
        controlsTimer.Start();
        Closed+=(_,_)=>{controlsTimer.Stop();dialogSurface?.Dispose();desktopSurface?.Dispose();};
    }

    // One local Vue tree per window or modal, never one browser per button.
    // XAML supplies measurement, bindings and existing command handlers. Only
    // retire a native visual after the matching Vue frame has mounted.
    private sealed class ControlSurface : IDisposable
    {
        readonly MainWindow owner;
        readonly Grid host;
        public readonly UIElement Target;
        public readonly WebView2 View=new(){DefaultBackgroundColor=Windows.UI.Color.FromArgb(0,0,0,0),IsHitTestVisible=false};
        readonly ConditionalWeakTable<Control,Key> keys=new();
        sealed record Key(int Id);
        sealed record Item(Control Control,Rect Bounds,ScrollViewer? Scroll);
        Dictionary<int,Item> active=[];
        readonly Dictionary<Control,double> hidden=[];
        readonly PointerEventHandler move;
        int serial,ack,frame,menu;
        Rect popup;
        static readonly Dictionary<string,NavigationNode> routes=NavigationCatalog.Roots.SelectMany(r=>r.Children.Prepend(r)).ToDictionary(r=>r.Key);
        bool ready,disposed,drag;
        string last="";
        DateTime next;
        bool dirty=true;
        static readonly JsonSerializerOptions json=new(JsonSerializerDefaults.Web);
        public ControlSurface(MainWindow owner,Grid host,UIElement target){
            this.owner=owner;this.host=host;Target=target;
            move=PointerMove;
            Grid.SetRowSpan(View,Math.Max(1,host.RowDefinitions.Count));
            Grid.SetColumnSpan(View,Math.Max(1,host.ColumnDefinitions.Count));
            View.Opacity=0;
            Canvas.SetZIndex(View,10000);
            // WinUI's SystemVisualBridge has its own theme brush beneath Chromium.
            View.Resources["BrushForThemeBackgroundColor"]=Brush("#00000000");
            View.Resources["BrushForThemeBackgroundColor_HC"]=Brush("#00000000");
            host.Children.Add(View);
            host.AddHandler(UIElement.PointerMovedEvent,move,true);
            host.LayoutUpdated+=Changed;
        }
        void Changed(object? s,object e)=>dirty=true;
        void PointerMove(object sender,PointerRoutedEventArgs e){
            if(!ready||menu!=0||drag)return;
            var point=e.GetCurrentPoint(View);
            if(!point.IsInContact)View.IsHitTestVisible=active.Values.Any(a=>a.Bounds.Contains(point.Position));
        }
        public async Task Start(){
            await owner.InitializeWeb(View);
            if(disposed)return;
            var core=View.CoreWebView2!;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.IsPinchZoomEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.WebMessageReceived+=Receive;
            core.ProcessFailed+=(_,_)=>{if(!disposed){ready=false;Restore();View.Visibility=Visibility.Collapsed;}};
            View.NavigateToString(File.ReadAllText(Path.Combine(AppContext.BaseDirectory,"Assets","Miuix","desktop.html")));
        }
        void Restore(){
            foreach(var (c,opacity) in hidden)c.Opacity=opacity;
            hidden.Clear();
        }
        public void Dispose(){
            if(disposed)return;
            disposed=true;host.LayoutUpdated-=Changed;
            host.RemoveHandler(UIElement.PointerMovedEvent,move);
            Restore();host.Children.Remove(View);View.Close();
        }
        static Rect Bounds(FrameworkElement c,UIElement relative)=>c.TransformToVisual(relative).TransformBounds(new Rect(0,0,c.ActualWidth,c.ActualHeight));
        void Clip(){
            var visual=ElementCompositionPreview.GetElementVisual(View);
            var shapes=active.Values.Select(i=>{
                var b=i.Bounds;
                float r=Math.Min(i.Control is NavigationViewItem?12:i.Control is Slider or CheckBox or ToggleSwitch?3:i.Control is TextBox or ComboBox or PasswordBox?12:22,(float)Math.Min(b.Width,b.Height)/2);
                return CanvasGeometry.CreateRoundedRectangle(null,b,r,r);
            }).ToList();
            try{
                if(menu!=0&&popup.Width>1)shapes.Add(CanvasGeometry.CreateRoundedRectangle(null,popup,20,20));
                using var shape=CanvasGeometry.CreateGroup(null,shapes.ToArray(),CanvasFilledRegionDetermination.Winding);
                var geo=visual.Compositor.CreatePathGeometry(new CompositionPath(shape));
                visual.Clip=visual.Compositor.CreateGeometricClip(geo);
            }finally{foreach(var shape in shapes)shape.Dispose();}
        }
        public void Draw(){
            if(disposed||!ready||View.ActualWidth<1||!View.IsLoaded)return;
            if(!dirty&&DateTime.UtcNow<next)return;
            dirty=false;next=DateTime.UtcNow.AddMilliseconds(350);
            var controls=new List<object>();
            var items=new Dictionary<int,Item>();
            void Visit(DependencyObject n,Rect clip,ScrollViewer? scroll){
                if(n is CalendarDatePicker or TimePicker or NumberBox or WebView2 or TextBlock or Image or FontIcon or ScrollBar)return;
                if(n is FrameworkElement fe){
                    if(fe.Visibility!=Visibility.Visible)return;
                    if(fe is ScrollViewer sv){
                        clip.Intersect(Bounds(sv,View));
                        if(clip.IsEmpty)return;
                        scroll=sv;
                    }
                }
                if(n is Control c && c is Microsoft.UI.Xaml.Controls.Button or AppBarButton or ToggleSwitch or CheckBox or Slider or TextBox or ComboBox or PasswordBox or ToggleButton or NavigationViewItem){
                    if(keys.TryGetValue(c,out var known)&&items.ContainsKey(known.Id))return;
                    if(c.ActualWidth<1||c.ActualHeight<1)return;
                    var b=Bounds(c,View);
                    if((c is NavigationViewItem||owner.navigation.Contains(c))&&b.Width>75)b.Width-=12;
                    if(c is NavigationViewItem&&b.Height>52)b.Height=44;
                    var visible=b;visible.Intersect(clip);
                    if(visible.IsEmpty||visible.Height<1||visible.Width<1)return;
                    int id=keys.GetValue(c,_=>new(++serial)).Id;
                    string label="",kind="button",placeholder="",glyph="";
                    string? header=(c switch{TextBox txt=>txt.Header,PasswordBox pw=>pw.Header,Slider slide=>slide.Header,ComboBox cb=>cb.Header,_=>null}) as string;
                    bool selected=false,childRoute=false,group=false;
                    bool blank=false,multi=false,readOnly=false,primary=false;
                    object? value=null;string[]? options=null;double min=0,max=1,step=1;int maxLength=0;
                    switch(c){
                        case NavigationViewItem nav:
                            if(nav.Tag is not string)return;
                            blank=true;label=nav.Content?.ToString()??"";break;
                        case AppBarButton a:label=a.Label;kind="command";blank=string.IsNullOrEmpty(label);break;
                        case CheckBox check: kind="check";label=check.Content as string??"";value=check.IsChecked==true;break;
                        case ToggleSwitch t:kind="switch";label=t.Header as string??"";value=t.IsOn;break;
                        case Slider s:kind="slider";min=s.Minimum;max=s.Maximum;step=s.StepFrequency;value=s.Value;break;
                        case ComboBox combo:
                            if(combo.IsEditable)return;
                            kind="choice";value=combo.SelectedIndex;
                            options=combo.Items.Select(o=>o switch{
                                ComboBoxItem ci=>ci.Content?.ToString(),Resume r=>r.Title,Job j=>j.Title,
                                ApplicationRecord a=>a.Title,_=>o?.ToString()
                            }??"").ToArray();
                            break;
                        case TextBox t:kind="field";value=t.Text;multi=t.AcceptsReturn;readOnly=t.IsReadOnly;placeholder=t.PlaceholderText;maxLength=t.MaxLength;break;
                        case PasswordBox p:kind="password";value=p.Password;placeholder=p.PlaceholderText;maxLength=p.MaxLength;break;
                        case ButtonBase btn:
                            blank=btn.Content is not string;label=btn.Content as string??ToolTipService.GetToolTip(btn) as string??"";
                            primary=btn.Name=="PrimaryButton"||btn.Background is SolidColorBrush brush&&brush.Color is {A:255,B:>190,R:<150}&&brush.Color.B-brush.Color.R>60;
                            break;
                    }
                    if(c is Microsoft.UI.Xaml.Controls.Button {Content:StackPanel metric}&&metric.Children.Count==2&&metric.Children[0] is TextBlock name&&metric.Children[1] is TextBlock count){
                        kind="metric";label=name.Text;value=count.Text;blank=false;
                    }
                    if(label=="●"&&c.Foreground is SolidColorBrush color){
                        kind="swatch";value=$"#{color.Color.R:X2}{color.Color.G:X2}{color.Color.B:X2}";
                        label=ToolTipService.GetToolTip(c) as string??label;
                    }
                    if(c.Tag is string route&&routes.TryGetValue(route,out var node)&&(c is NavigationViewItem||owner.navigation.Contains(c))){
                        kind="nav";glyph=node.Glyph;label=node.Label;blank=false;
                        childRoute=NavigationCatalog.ParentKey(route)!=null;
                        group=node.IsGroup;
                        selected=NavigationCatalog.SelectedKey(owner.currentPage)==route;
                        if(node.IsGroup)label+=((c as NavigationViewItem)?.IsExpanded??owner.expandedNavigationGroups.Contains(route))?"   ⌃":"   ⌄";
                    }
                    if(blank)return;
                    if(string.IsNullOrEmpty(label))label=header??Microsoft.UI.Xaml.Automation.AutomationProperties.GetName(c);
                    double[] box=[b.X,b.Y,b.Width,b.Height,visible.Top-b.Top,b.Right-visible.Right,b.Bottom-visible.Bottom,visible.Left-b.Left];
                    controls.Add(new{id,kind,label,header,glyph,childRoute,group,selected,value,primary,multi,readOnly,placeholder,maxLength,min,max,step,items=options,box=box.Select(v=>Math.Round(v,1)),font=Math.Clamp(c.FontSize,12,18),disabled=!c.IsEnabled});
                    items.Add(id,new(c,visible,scroll));
                    if(c is NavigationViewItem parent&&parent.IsExpanded)
                        foreach(var child in parent.MenuItems.OfType<NavigationViewItem>())if(child.IsLoaded&&!items.ContainsKey(keys.GetValue(child,_=>new(++serial)).Id))Visit(child,clip,scroll);
                    return;
                }
                for(int i=0,count=VisualTreeHelper.GetChildrenCount(n);i<count;i++)Visit(VisualTreeHelper.GetChild(n,i),clip,scroll);
            }
            Visit(Target,new Rect(0,0,View.ActualWidth,View.ActualHeight),null);
            string payload=JsonSerializer.Serialize(controls,json);
            string signature=darkStyle+":"+ack+":"+payload;
            if(signature==last)return;
            active=items;Clip();last=signature;
            if(!items.ContainsKey(menu)){menu=0;popup=default;}
            View.CoreWebView2!.PostWebMessageAsJson($"{{\"frame\":{++frame},\"dark\":{(darkStyle?"true":"false")},\"ack\":{ack},\"controls\":{payload}}}");
        }
        void Receive(CoreWebView2 sender,CoreWebView2WebMessageReceivedEventArgs e){
            if(disposed||e.Source!="about:blank"||owner.closing)return;
            using var doc=JsonDocument.Parse(e.WebMessageAsJson);
            var m=doc.RootElement;int id=m.GetProperty("id").GetInt32();
            var op=m.GetProperty("op").GetString();m.TryGetProperty("value",out var v);
            if(op=="ready"){ready=true;Draw();return;}
            if(op=="drawn"){
                View.Opacity=1;
                if(v.GetInt32()!=frame)return;
                var current=active.Values.Select(x=>x.Control).ToHashSet();
                foreach(var c in hidden.Keys.Except(current).ToArray()){c.Opacity=hidden[c];hidden.Remove(c);}
                foreach(var c in current)if(hidden.TryAdd(c,c.Opacity))c.Opacity=0;
                return;
            }
            if(op=="drag"){drag=v.GetBoolean();return;}
            if(op=="shortcut"&&Target==owner.shell&&owner.dialogSurface==null){
                if(v.GetString()=="s"&&owner.currentPage=="editor")_=owner.Run(owner.SaveEditorExplicitly);
                if(v.GetString()=="k")_=owner.Run(()=>owner.ShowWorkspaceTools());
                return;
            }
            if(op=="scroll"){
                var pt=new Point(v[0].GetDouble(),v[1].GetDouble());
                var scroll=active.Values.FirstOrDefault(a=>a.Bounds.Contains(pt))?.Scroll;
                if(scroll!=null)scroll.ChangeView(null,scroll.VerticalOffset+v[2].GetDouble(),null,true);
                dirty=true;return;
            }
            if(!active.TryGetValue(id,out var item)||!item.Control.IsLoaded||!item.Control.IsEnabled)return;
            var target=item.Control;dirty=true;
            if(op=="menu"){
                menu=v.GetBoolean()?id:0;popup=default;
                if(menu!=0)View.IsHitTestVisible=true;
                Clip();return;
            }
            if(op=="popup"&&id==menu){
                popup=new Rect(v[0].GetDouble(),v[1].GetDouble(),v[2].GetDouble(),v[3].GetDouble());
                Clip();return;
            }
            if(op=="select"&&target is TextBox text){
                int start=Math.Clamp(v[0].GetInt32(),0,text.Text.Length);
                text.Select(start,Math.Clamp(v[1].GetInt32(),0,text.Text.Length-start));return;
            }
            if(op=="press"){
                if(target is NavigationViewItem nav){
                    if(nav.MenuItems.Count>0){
                        if(owner.modernNavigation!=null&&!owner.modernNavigation.IsPaneOpen)owner.modernNavigation.IsPaneOpen=true;
                        nav.IsExpanded=!nav.IsExpanded;
                    }
                    else if(nav.Tag is string key)_=owner.Run(()=>owner.Navigate(key));
                }else if(target is ToggleButton t)t.IsChecked=t.IsChecked!=true;
                else if((FrameworkElementAutomationPeer.FromElement(target)??FrameworkElementAutomationPeer.CreatePeerForElement(target))?.GetPattern(PatternInterface.Invoke) is IInvokeProvider command)command.Invoke();
            }
            if(op!="edit")return;
            ack=v.GetProperty("seq").GetInt32();var val=v.GetProperty("value");
            switch(target){
                case TextBox t when !t.IsReadOnly:t.Text=val.GetString()??"";break;
                case PasswordBox p:p.Password=val.GetString()??"";break;
                case ToggleSwitch s:s.IsOn=val.GetBoolean();break;
                case CheckBox b:b.IsChecked=val.GetBoolean();break;
                case ComboBox box when val.GetInt32()>=0&&val.GetInt32()<box.Items.Count:box.SelectedIndex=val.GetInt32();break;
                case Slider slider:slider.Value=Math.Clamp(val.GetDouble(),slider.Minimum,slider.Maximum);break;
            }
        }
    }
}
